import { randomInt } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AuthenticatedUser,
  DevicePairingResponse,
  DevicePairingStatusResponse,
  DeviceResponse,
} from '@signage/shared-types';
import { type Model, mongo, type Types } from 'mongoose';
import { createToken, hashToken } from '../common/auth/tokens.js';
import { DevicePairing } from './device-pairing.schema.js';
import { DevicesService } from './devices.service.js';
import type { PairDeviceDto } from './dto/device.dto.js';

const PAIRING_LIFETIME_MS = 10 * 60_000;
const CODE_LENGTH = 6;
/** Leaves out characters that look alike on a TV: 0 O, 1 I L, 2 Z, 5 S, 8 B. */
const CODE_ALPHABET = '34679ACDEFGHJKMNPQRTUVWXY';

@Injectable()
export class DevicePairingsService {
  constructor(
    @InjectModel(DevicePairing.name) private readonly model: Model<DevicePairing>,
    private readonly devices: DevicesService,
  ) {}

  /** Step 1: a TV asks for a code to display. */
  async start(): Promise<DevicePairingResponse> {
    const secret = createToken();
    const expiresAt = new Date(Date.now() + PAIRING_LIFETIME_MS);
    for (let attempt = 1; ; attempt += 1) {
      const code = createCode();
      try {
        await this.model.create({ code, secretHash: hashToken(secret), expiresAt });
        return { code, secret, expiresAt: expiresAt.toISOString() };
      } catch (error) {
        const codeTaken = error instanceof mongo.MongoServerError && error.code === 11000;
        if (!codeTaken || attempt === 5) throw error;
      }
    }
  }

  /** Step 2: an administrator enters the code. */
  async pairNewDevice(
    organizationId: Types.ObjectId,
    dto: PairDeviceDto,
    actor: AuthenticatedUser,
  ): Promise<DeviceResponse> {
    // Checked first, so that a mistyped code or a taken name changes nothing.
    await this.checkCode(dto.code);
    const device = await this.devices.create(organizationId, {
      name: dto.name,
      locationId: dto.locationId,
    });
    try {
      await this.claim(dto.code, device._id);
    } catch (error) {
      await this.devices.discard(device);
      throw error;
    }
    await this.devices.record('device.paired', device, actor);
    return this.devices.toResponse(device);
  }

  /** Step 2 for a device that already exists. Any TV paired with it before stops working. */
  async pairExistingDevice(
    organizationId: Types.ObjectId,
    deviceId: Types.ObjectId,
    code: string,
    actor: AuthenticatedUser,
  ): Promise<DeviceResponse> {
    await this.checkCode(code);
    const device = await this.devices.prepareForPairing(organizationId, deviceId);
    // An earlier TV must not collect the new credentials with its old secret.
    await this.model.deleteMany({ deviceId });
    await this.claim(code, deviceId);
    await this.devices.record('device.paired', device, actor);
    return this.devices.toResponse(device);
  }

  /** Step 3: the TV collects its credentials. 404 tells it to ask for a new code. */
  async status(secret: string): Promise<DevicePairingStatusResponse> {
    const pairing = await this.model.findOne({
      secretHash: hashToken(secret),
      expiresAt: { $gt: new Date() },
    });
    if (!pairing) throw new NotFoundException('This pairing has expired');
    if (!pairing.deviceId) return { status: 'pending' };

    const issued = await this.devices.issueFirstToken(pairing.deviceId);
    if (!issued) throw new NotFoundException('This pairing has already been used');
    return { status: 'paired', ...issued };
  }

  private async checkCode(code: string): Promise<void> {
    if (!(await this.model.exists(unusedPairing(code)))) throw invalidCode();
  }

  private async claim(code: string, deviceId: Types.ObjectId): Promise<void> {
    const pairing = await this.model.findOneAndUpdate(unusedPairing(code), {
      // More time for the TV to collect its credentials, should its connection drop.
      $set: { deviceId, expiresAt: new Date(Date.now() + PAIRING_LIFETIME_MS) },
    });
    if (!pairing) throw invalidCode();
  }
}

const unusedPairing = (code: string) => ({ code, deviceId: null, expiresAt: { $gt: new Date() } });

const invalidCode = () =>
  new NotFoundException('That code is wrong or has expired. Check the code on the TV.');

const createCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
