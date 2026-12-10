import { useT } from '@/i18n';

interface FooterProps {
  className?: string;
  hideBorder?: boolean;
}

export function Footer({ className = '', hideBorder = false }: FooterProps) {
  const { t } = useT();

  return (
    <footer
      role="contentinfo"
      className={`w-full text-center text-[11px] sm:text-xs text-muted-foreground py-6 px-4 ${
        hideBorder ? '' : 'border-t border-border'
      } ${className}`}
    >
      <div className="max-w-lg mx-auto flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 leading-relaxed">
        <span>{t('home.footer')}</span>
      </div>
    </footer>
  );
}

export default Footer;
