import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
import { normalizeEmail } from '../common/normalize-email.js';
import {
  hashPassword,
  InvalidPasswordError,
  validateNewPassword,
  verifyPassword,
} from '../common/security/password-hasher.js';
import { PasswordResetToken } from '../database/entities/password-reset-token.entity.js';
import { User } from '../database/entities/user.entity.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordResetEmailService } from './password-reset-email.service.js';

const RESET_TOKEN_LIFETIME_MS = 30 * 60 * 1000;
const GENERIC_RESET_MESSAGE =
  'Si un compte correspond à cette adresse, les instructions pourront être envoyées si le service email est disponible.';

@Injectable()
export class PasswordManagementService {
  private readonly logger = new Logger(PasswordManagementService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokens: Repository<PasswordResetToken>,
    private readonly emailService: PasswordResetEmailService,
  ) {}

  async changePassword(userId: string, input: ChangePasswordDto): Promise<void> {
    if (input.newPassword !== input.confirmPassword) {
      throw new BadRequestException('La confirmation du nouveau mot de passe ne correspond pas.');
    }
    this.validatePassword(input.newPassword);

    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.id = :userId', { userId })
      .getOne();
    if (!user) {
      throw new UnauthorizedException('La session n’est plus valide.');
    }
    if (!(await verifyPassword(input.currentPassword, user.password))) {
      throw new UnauthorizedException('Le mot de passe actuel est incorrect.');
    }
    if (await verifyPassword(input.newPassword, user.password)) {
      throw new BadRequestException('Le nouveau mot de passe doit être différent de l’ancien.');
    }

    user.password = await hashPassword(input.newPassword);
    await this.users.save(user);
  }

  async requestPasswordReset(emailInput: string): Promise<{ message: string }> {
    // Vérifier la configuration avant toute recherche évite de révéler si l’email existe.
    if (!this.emailService.isConfigured()) {
      throw new ServiceUnavailableException(
        'La réinitialisation du mot de passe est temporairement indisponible.',
      );
    }

    const email = normalizeEmail(emailInput);
    const user = await this.users
      .createQueryBuilder('user')
      .where('LOWER(user.email) = :email', { email })
      .getOne();
    if (!user) return { message: GENERIC_RESET_MESSAGE };

    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hashResetToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESET_TOKEN_LIFETIME_MS);
    let savedTokenId: string | null = null;

    try {
      const savedToken = await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const lockedUser = await users.findOne({
          where: { id: user.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!lockedUser) return null;

        const tokens = manager.getRepository(PasswordResetToken);
        await tokens.update(
          { userId: user.id, usedAt: IsNull() },
          { usedAt: now },
        );
        return tokens.save(
          tokens.create({
            userId: user.id,
            tokenHash,
            expiresAt,
            usedAt: null,
          }),
        );
      });

      if (!savedToken) return { message: GENERIC_RESET_MESSAGE };
      savedTokenId = savedToken.id;
      await this.emailService.sendResetLink(email, token);
    } catch {
      if (savedTokenId) {
        await this.resetTokens.update({ id: savedTokenId }, { usedAt: new Date() }).catch(() => undefined);
      }
      // Ne jamais journaliser l’adresse, le jeton ou la réponse du fournisseur.
      this.logger.error('La remise du message de réinitialisation a échoué.');
    }

    return { message: GENERIC_RESET_MESSAGE };
  }

  async resetPassword(input: ResetPasswordDto): Promise<void> {
    if (input.newPassword !== input.confirmPassword) {
      throw new BadRequestException('La confirmation du nouveau mot de passe ne correspond pas.');
    }
    this.validatePassword(input.newPassword);
    const tokenHash = this.hashResetToken(input.token);
    const passwordHash = await hashPassword(input.newPassword);
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      const tokens = manager.getRepository(PasswordResetToken);
      const resetToken = await tokens.findOne({
        where: { tokenHash },
        lock: { mode: 'pessimistic_write' },
      });
      if (!resetToken || resetToken.usedAt || resetToken.expiresAt <= now) {
        throw new BadRequestException('Le lien de réinitialisation est invalide ou expiré.');
      }

      const users = manager.getRepository(User);
      const user = await users.findOne({
        where: { id: resetToken.userId },
        select: { id: true },
      });
      if (!user) {
        throw new BadRequestException('Le lien de réinitialisation est invalide ou expiré.');
      }

      await users.update({ id: user.id }, { password: passwordHash });
      await tokens.update(
        { userId: user.id, usedAt: IsNull() },
        { usedAt: now },
      );
    });
  }

  private validatePassword(password: string): void {
    try {
      validateNewPassword(password);
    } catch (error) {
      if (error instanceof InvalidPasswordError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
