import { plainToInstance, Transform } from 'class-transformer';
import { ArrayNotEmpty, IsIn, IsInt, IsNotEmpty, IsString, IsUrl, Matches, Max, Min, validateSync } from 'class-validator';

const NODE_ENVS = ['development', 'test', 'production'] as const;
const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'] as const;

export class Env {
  @IsIn(NODE_ENVS)
  NODE_ENV: (typeof NODE_ENVS)[number] = 'development';

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @Matches(/^mongodb(\+srv)?:\/\/[^<>]+$/, {
    message: 'MONGODB_URI must be a mongodb:// or mongodb+srv:// URI with its <placeholders> filled in',
  })
  MONGODB_URI: string;

  @Transform(({ value }) =>
    String(value)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  @ArrayNotEmpty()
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_tld: false,
      allow_query_components: false,
      allow_fragments: false,
    },
    { each: true },
  )
  @Matches(/[^/]$/, { each: true, message: 'CORS_ORIGINS entries must not end with a slash' })
  CORS_ORIGINS: string[];

  @IsIn(LOG_LEVELS)
  LOG_LEVEL: (typeof LOG_LEVELS)[number] = 'info';

  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true, require_tld: false },
    { message: 'SUPABASE_URL must be the project URL, such as https://abcd.supabase.co' },
  )
  SUPABASE_URL: string;

  @IsString()
  @IsNotEmpty()
  SUPABASE_SERVICE_ROLE_KEY: string;

  @IsString()
  @IsNotEmpty()
  SUPABASE_BUCKET: string = 'media';

  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(5_000)
  MAX_VIDEO_SIZE_MB: number = 50;
}

/** Stops startup with every problem listed. Values are left out because they may be secrets. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, raw, { exposeDefaultValues: true });
  const errors = validateSync(env, { validationError: { target: false, value: false } });

  if (errors.length > 0) {
    const problems = errors.flatMap((error) => Object.values(error.constraints ?? {}));
    throw new Error(`Invalid environment configuration:\n- ${problems.join('\n- ')}`);
  }
  return env;
}
