'use client';

import React from 'react';
import { motion } from 'motion/react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import { cn } from '@/lib/utils';

export type OtpVerificationState = 'idle' | 'checking' | 'error' | 'verified';

export interface OtpVerificationProps {
  value: string;
  onChange: (value: string) => void;
  state: OtpVerificationState;
  errorMessage?: string;
  onComplete?: (value: string) => void;
  disabled?: boolean;
}

const SLOT_STATE_CLASSES: Record<OtpVerificationState, string> = {
  idle: 'border-gray-200 bg-white text-gray-900 data-[active=true]:border-[#2F75B5] data-[active=true]:ring-[#2F75B5]/25',
  checking:
    'border-[#2F75B5]/60 bg-blue-50/40 text-[#0F4C81] animate-pulse',
  error:
    'border-red-500 bg-red-50/70 text-red-700 data-[active=true]:border-red-500 data-[active=true]:ring-red-200',
  verified:
    'border-emerald-500 bg-emerald-50/80 text-emerald-700',
};

export const OtpVerification: React.FC<OtpVerificationProps> = ({
  value,
  onChange,
  state,
  errorMessage = 'Wrong verification code. Please check the 6-digit SMS code and try again.',
  onComplete,
  disabled = false,
}) => {
  const isLocked = disabled || state === 'checking' || state === 'verified';
  const slotClass = cn(
    'h-12 w-10 sm:w-11 text-lg font-bold border-2 transition-colors',
    SLOT_STATE_CLASSES[state]
  );

  return (
    <div className="space-y-3" data-otp-state={state}>
      <motion.div
        animate={
          state === 'error'
            ? { x: [0, -8, 8, -5, 5, 0] }
            : state === 'verified'
              ? { scale: [1, 1.03, 1] }
              : { x: 0, scale: 1 }
        }
        transition={{ duration: 0.35 }}
        className="flex justify-center"
      >
        <InputOTP
          maxLength={6}
          pattern={REGEXP_ONLY_DIGITS}
          value={value}
          onChange={onChange}
          onComplete={onComplete}
          disabled={isLocked}
          aria-label="6-digit verification code"
          aria-invalid={state === 'error'}
        >
          <InputOTPGroup>
            {[0, 1, 2].map((index) => (
              <InputOTPSlot key={index} index={index} className={slotClass} />
            ))}
          </InputOTPGroup>
          <InputOTPSeparator className="text-gray-400" />
          <InputOTPGroup>
            {[3, 4, 5].map((index) => (
              <InputOTPSlot key={index} index={index} className={slotClass} />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </motion.div>

      {/* Explicit State Feedback Banner */}
      {state === 'checking' ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs font-medium text-[#0F4C81]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Checking verification code...
        </div>
      ) : null}

      {state === 'error' ? (
        <div
          role="alert"
          className="flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {state === 'verified' ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Code verified — signing you in...</span>
        </div>
      ) : null}
    </div>
  );
};
