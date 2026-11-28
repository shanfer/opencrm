import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';

@Module({ controllers: [AuthController, SecurityController], providers: [AuthService, SecurityService], exports: [AuthService] })
export class AuthModule {}
