import { useAppState } from '@components/common/context/app.js';
import { useFormContext } from '@components/common/form/Form.js';
import { _ } from '@evershop/evershop/lib/locale/translate/_';
import React from 'react';

const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TOKEN_FIELD = 'turnstileToken';
const ACTION = 'login';

interface TurnstileRenderOptions {
  sitekey: string;
  action: string;
  appearance: 'always';
  theme: 'auto';
  'response-field': boolean;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
}

interface TurnstileApi {
  render: (element: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;

function waitForTurnstile(tries = 20): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (tries <= 0) return Promise.reject(new Error('missing'));
  return new Promise((resolve) => {
    setTimeout(resolve, 50);
  }).then(() => waitForTurnstile(tries - 1));
}

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('browser'));
  }
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = 'true';
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('load failed'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise.then(() => waitForTurnstile());
}

/** True once the widget has issued a token for this form. */
export function useTurnstileVerified(): boolean {
  const { watch } = useFormContext();
  const token = watch(TOKEN_FIELD);
  return typeof token === 'string' && token.length > 0;
}

/**
 * Cloudflare Turnstile checkbox. The token is stored on the form as
 * `turnstileToken`. Sign-in posts it with the password. The widget resets
 * after each attempt because a token can be used once.
 */
export function TurnstileField() {
  const { config } = useAppState();
  const siteKey =
    typeof config?.turnstileSiteKey === 'string' ? config.turnstileSiteKey : '';
  const {
    register,
    setValue,
    watch,
    formState: { isSubmitting, errors }
  } = useFormContext();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const widgetIdRef = React.useRef<string | null>(null);
  const [phase, setPhase] = React.useState<'loading' | 'ready' | 'broken'>(
    'loading'
  );
  const wasSubmitting = React.useRef(false);

  React.useEffect(() => {
    register(TOKEN_FIELD, {
      required: _('Verification is required')
    });
  }, [register]);

  const clearToken = React.useCallback(() => {
    setValue(TOKEN_FIELD, '', { shouldDirty: true, shouldValidate: false });
  }, [setValue]);

  const resetWidget = React.useCallback(() => {
    clearToken();
    const widgetId = widgetIdRef.current;
    if (widgetId && window.turnstile) {
      window.turnstile.reset(widgetId);
    }
  }, [clearToken]);

  React.useEffect(() => {
    if (wasSubmitting.current && !isSubmitting) {
      resetWidget();
    }
    wasSubmitting.current = isSubmitting;
  }, [isSubmitting, resetWidget]);

  React.useEffect(() => {
    if (!siteKey) return undefined;
    let cancelled = false;
    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action: ACTION,
          appearance: 'always',
          theme: 'auto',
          'response-field': false,
          callback: (token) => {
            if (cancelled) return;
            setValue(TOKEN_FIELD, token, {
              shouldDirty: true,
              shouldValidate: true
            });
          },
          'expired-callback': () => {
            if (cancelled) return;
            clearToken();
            const widgetId = widgetIdRef.current;
            if (widgetId && window.turnstile) window.turnstile.reset(widgetId);
          },
          'error-callback': () => {
            if (cancelled) return;
            clearToken();
            setPhase('broken');
          }
        });
        if (!cancelled) setPhase('ready');
      })
      .catch(() => {
        if (!cancelled) setPhase('broken');
      });
    return () => {
      cancelled = true;
      const widgetId = widgetIdRef.current;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
      widgetIdRef.current = null;
    };
  }, [siteKey, setValue, clearToken]);

  const token = watch(TOKEN_FIELD);
  const hasToken = typeof token === 'string' && token.length > 0;
  const fieldError = errors?.[TOKEN_FIELD]?.message;
  const unavailable = !siteKey;
  const broken = phase === 'broken';

  return (
    <div className="login__turnstile space-y-2" data-turnstile-field={phase}>
      <p className="text-sm text-muted-foreground">{_('Verify you are human')}</p>
      {unavailable ? (
        <p className="text-sm text-destructive" role="alert">
          {_('Human verification is unavailable.')}
        </p>
      ) : (
        <div
          ref={containerRef}
          className={isSubmitting ? 'pointer-events-none opacity-60' : undefined}
        />
      )}
      {!unavailable && !broken && phase === 'loading' ? (
        <p className="text-sm text-muted-foreground">{_('Loading the human check…')}</p>
      ) : null}
      {broken ? (
        <p className="text-sm text-destructive" role="alert">
          {_('The human check could not be loaded. Refresh the page and try again.')}
        </p>
      ) : null}
      {!unavailable && !broken && !hasToken && phase === 'ready' ? (
        <p className="text-sm text-muted-foreground">
          {_('Complete the check to continue.')}
        </p>
      ) : null}
      {typeof fieldError === 'string' && fieldError ? (
        <p className="text-sm text-destructive" role="alert">
          {fieldError}
        </p>
      ) : null}
    </div>
  );
}
