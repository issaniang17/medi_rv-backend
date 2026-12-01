import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
} from 'typeorm';
import { User } from './user.entity.js';

/**
 * Jeton temporaire à usage unique (stocké sous forme de hash SHA-256) pour la réinitialisation du mot de passe.
 */
@Entity({ name: 'password_reset_tokens' })
@Index('idx_password_reset_tokens_user_id', ['userId'])
@Unique('uq_password_reset_tokens_token_hash', ['tokenHash'])
export class PasswordResetToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'userId', type: 'uuid' })
  userId: string;

  @Column({ name: 'tokenHash', type: 'varchar', length: 255 })
  tokenHash: string;

  @Column({ name: 'expiresAt', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'usedAt', type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, (user) => user.passwordResetTokens, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'fk_password_reset_tokens_user' })
  user?: Relation<User>;
}
