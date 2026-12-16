import { GlassButton } from '../liquid-glass/glass-button.tsx';

/** Default clear-glass button for primary / destructive actions in dialogs and panels. */
export function GlassAction({ children, className = '', ...rest }) {
  return (
    <GlassButton size="md" className={`glass-action ${className}`.trim()} {...rest}>
      {children}
    </GlassButton>
  );
}
