import type {
  DeviceCommandResultRequest,
  DeviceCommandType,
  SendDeviceCommandRequest,
} from '@signage/shared-types';
import { IsBoolean, IsIn } from 'class-validator';

const COMMANDS: DeviceCommandType[] = ['restart', 'sync', 'clear_files'];

export class SendCommandDto implements SendDeviceCommandRequest {
  @IsIn(COMMANDS)
  type: DeviceCommandType;
}

export class CommandResultDto implements DeviceCommandResultRequest {
  @IsBoolean()
  ok: boolean;
}
