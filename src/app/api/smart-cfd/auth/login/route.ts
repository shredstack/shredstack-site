import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { createMagicLinkToken, FITNESS_TEST_PATH, isSafeRedirect } from '@/lib/smart-cfd-auth';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

// Each request sends an email: keep scripts from using this as a mail cannon.
const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

export async function POST(request: NextRequest) {
  if (!limiter.check(clientIp(request)).ok) {
    return NextResponse.json({ error: 'Too many sign-in requests. Try again in a few minutes.' }, { status: 429 });
  }
  try {
    const { email, redirectTo } = await request.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    // Validate redirectTo against allowlist to prevent open redirects
    const validRedirect = isSafeRedirect(redirectTo) ? redirectTo : undefined;

    const isHyrox = validRedirect?.includes('hyrox-tracker');
    // The fitness test scorer is open to anyone (sign-in only syncs history across devices).
    const isFitnessTest = validRedirect?.startsWith(FITNESS_TEST_PATH);

    // Gate CrossFit Smart Insights to allowed emails only
    if (!isHyrox && !isFitnessTest) {
      const allowedEmails = [
        'sarah.dorich@gmail.com',
        'shredstacksarah@gmail.com',
      ];
      if (!allowedEmails.includes(email.toLowerCase())) {
        return NextResponse.json(
          { error: 'CrossFit Smart Insights is currently in private beta. Access is limited to invited users.' },
          { status: 403 }
        );
      }
    }

    const token = await createMagicLinkToken(email, validRedirect);

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin;
    const verifyUrl = `${baseUrl}/api/smart-cfd/auth/verify?token=${token}`;

    const emailTitle = isFitnessTest ? 'How Fit Are You? Test Scorer' : isHyrox ? 'HYROX Training Tracker' : 'Smart CFD Insights';
    const emailSubject = isFitnessTest ? 'Your sign-in link for the How Fit Are You? scorer' : `Sign in to ${emailTitle}`;
    // The scorer also has an "Email me my results" report; say plainly which one this is.
    const emailIntro = isFitnessTest
      ? 'Click the button below to sign in and sync your test results across your devices. This link expires in 15 minutes. Looking for your results? Use "Email me my results" under your fitness profile on the scorer.'
      : 'Click the link below to sign in. This link expires in 15 minutes.';
    const accentColor = isFitnessTest ? '#06b6d4' : isHyrox ? '#f97316' : '#6366f1';

    if (resend) {
      await resend.emails.send({
        from: 'ShredStack <noreply@shredstack.net>',
        to: email,
        subject: emailSubject,
        html: `
          <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
            <h2 style="color: #e8e8f0; margin-bottom: 8px;">${emailTitle}</h2>
            <p style="color: #8888a0; margin-bottom: 24px;">${emailIntro}</p>
            <a href="${verifyUrl}" style="display: inline-block; background: ${accentColor}; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
              Sign In
            </a>
            <p style="color: #8888a0; font-size: 12px; margin-top: 24px;">If you didn't request this, you can safely ignore this email.</p>
          </div>
        `,
      });
    } else {
      // Dev fallback: log the link to console
      console.log(`\n🔗 Magic link for ${email}:\n${verifyUrl}\n`);
    }

    return NextResponse.json({ message: 'Magic link sent! Check your email.' });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Failed to send magic link' }, { status: 500 });
  }
}
