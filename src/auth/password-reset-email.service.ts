import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class PasswordResetEmailService {
  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.config.get<string>('RESEND_API_KEY')?.trim() &&
        this.config.get<string>('EMAIL_FROM')?.trim() &&
        this.getFrontendOrigin(),
    );
  }

  async sendResetLink(email: string, token: string): Promise<void> {
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const from = this.config.get<string>('EMAIL_FROM')?.trim();
    const frontendOrigin = this.getFrontendOrigin();
    if (!apiKey || !from || !frontendOrigin) {
      throw new Error('Email delivery is not configured.');
    }

    const resetUrl = new URL('/auth/reset-password', frontendOrigin);
    resetUrl.searchParams.set('token', token);
    const safeUrl = resetUrl.toString().replaceAll('&', '&amp;');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from,
        to: [email],
        subject: 'Réinitialisation de votre mot de passe MediRV',
        text: `Pour définir un nouveau mot de passe, ouvrez ce lien (valable 30 minutes) : ${resetUrl.toString()}`,
        html: `<p>Une demande de réinitialisation a été effectuée pour votre compte MediRV.</p><p><a href="${safeUrl}">Choisir un nouveau mot de passe</a></p><p>Ce lien expire dans 30 minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez cet email.</p>`,
      }),
    });

    if (!response.ok) {
      // Ne pas lire ni journaliser le corps fournisseur : il pourrait inclure des données personnelles.
      throw new Error('Email provider rejected the reset email.');
    }
  }

  private getFrontendOrigin(): string | null {
    const origin = this.config.get<string>('CORS_ORIGIN', 'http://localhost:5173');
    try {
      const parsed = new URL(origin);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
        return null;
      }
      if (this.config.get<string>('NODE_ENV') === 'production' && parsed.protocol !== 'https:') {
        return null;
      }
      return parsed.origin;
    } catch {
      return null;
    }
  }
}
