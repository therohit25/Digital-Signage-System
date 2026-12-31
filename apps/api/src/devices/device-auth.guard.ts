import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { HydratedDocument } from 'mongoose';
import { Public } from '../common/auth/decorators.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import type { Device } from './device.schema.js';
import { DevicesService } from './devices.service.js';

type DeviceRequest = Request & { device: HydratedDocument<Device> };

/** Players react differently: 401 means "pair again", 403 means "keep your credentials and wait". */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly devices: DevicesService,
    private readonly organizations: OrganizationsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<DeviceRequest>();
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const device = token ? await this.devices.authenticate(token) : null;
    if (!device) throw new UnauthorizedException('This device is not paired');

    const organization = await this.organizations.find(device.organizationId);
    if (organization?.status !== 'active') {
      throw new ForbiddenException('The organization is suspended');
    }
    request.device = device;
    return true;
  }
}

/** Opens routes to paired devices instead of signed-in users. */
export const ForDevices = () => applyDecorators(Public(), UseGuards(DeviceAuthGuard));

export const CurrentDevice = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<DeviceRequest>().device,
);
