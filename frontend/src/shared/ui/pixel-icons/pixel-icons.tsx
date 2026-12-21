import type { SVGProps } from 'react';

export type PixelCategoryIconKind = 'potion' | 'scroll' | 'gear';
export type PixelClassIconKind = 'fighter' | 'wizard' | 'rogue';

type PixelIconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

function PixelSvg({ size = 16, children, className, ...props }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

/** 16x16 пиксельная колба зелья лечения */
export function PotionIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      {/* Пробка */}
      <rect x="6" y="1" width="4" height="2" fill="#8C5A2B" />
      <rect x="7" y="1" width="1" height="1" fill="#C89438" />
      {/* Горлышко */}
      <rect x="5" y="3" width="6" height="1" fill="#3B2E26" />
      <rect x="6" y="4" width="4" height="2" fill="#3B2E26" />
      <rect x="7" y="4" width="2" height="2" fill="#DCEEE2" />
      {/* Контур колбы */}
      <rect x="4" y="6" width="8" height="1" fill="#3B2E26" />
      <rect x="3" y="7" width="10" height="6" fill="#3B2E26" />
      <rect x="4" y="13" width="8" height="1" fill="#3B2E26" />
      <rect x="5" y="14" width="6" height="1" fill="#3B2E26" />
      {/* Стекло и жидкость */}
      <rect x="5" y="7" width="6" height="2" fill="#E8F4EC" />
      <rect x="4" y="9" width="8" height="4" fill="#1F6B40" />
      <rect x="5" y="13" width="6" height="1" fill="#164E2E" />
      {/* Блик */}
      <rect x="5" y="8" width="1" height="3" fill="#FFFDF7" />
      <rect x="6" y="10" width="1" height="1" fill="#4FA873" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный магический свиток с печатью */
export function ScrollIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      {/* Верхний валик */}
      <rect x="3" y="2" width="10" height="3" fill="#3B2E26" />
      <rect x="4" y="3" width="8" height="1" fill="#E3B857" />
      <rect x="2" y="3" width="1" height="1" fill="#7C5618" />
      <rect x="13" y="3" width="1" height="1" fill="#7C5618" />
      {/* Тело свитка */}
      <rect x="3" y="5" width="10" height="7" fill="#3B2E26" />
      <rect x="4" y="5" width="8" height="7" fill="#F4EBD9" />
      {/* Руны */}
      <rect x="5" y="6" width="4" height="1" fill="#38558C" />
      <rect x="5" y="8" width="6" height="1" fill="#38558C" />
      <rect x="5" y="10" width="3" height="1" fill="#7B8FB5" />
      {/* Восковая печать */}
      <rect x="9" y="9" width="3" height="3" fill="#A62626" />
      <rect x="10" y="10" width="1" height="1" fill="#E3B857" />
      {/* Нижний валик */}
      <rect x="3" y="12" width="10" height="3" fill="#3B2E26" />
      <rect x="4" y="13" width="8" height="1" fill="#C89438" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный факел / снаряжение */
export function GearIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      {/* Пламя */}
      <rect x="7" y="1" width="2" height="2" fill="#E3B857" />
      <rect x="6" y="2" width="4" height="3" fill="#C86D28" />
      <rect x="7" y="3" width="2" height="2" fill="#F7D87C" />
      <rect x="6" y="5" width="4" height="1" fill="#A62626" />
      {/* Чаша факела */}
      <rect x="5" y="6" width="6" height="2" fill="#3B2E26" />
      <rect x="6" y="6" width="4" height="1" fill="#C89438" />
      {/* Древко */}
      <rect x="6" y="8" width="4" height="7" fill="#3B2E26" />
      <rect x="7" y="8" width="2" height="6" fill="#8C5A2B" />
      <rect x="7" y="9" width="1" height="4" fill="#B07A45" />
    </PixelSvg>
  );
}

/** 16x16 пиксельная золотая монета (gp) */
export function CoinIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="5" y="1" width="6" height="1" fill="#3B2E26" />
      <rect x="3" y="2" width="10" height="1" fill="#3B2E26" />
      <rect x="2" y="3" width="12" height="10" fill="#3B2E26" />
      <rect x="3" y="13" width="10" height="1" fill="#3B2E26" />
      <rect x="5" y="14" width="6" height="1" fill="#3B2E26" />
      {/* Тело монеты */}
      <rect x="5" y="2" width="6" height="12" fill="#C89438" />
      <rect x="3" y="4" width="10" height="8" fill="#C89438" />
      <rect x="4" y="3" width="8" height="10" fill="#E3B857" />
      {/* Тень обода */}
      <rect x="11" y="5" width="1" height="6" fill="#7C5618" />
      <rect x="5" y="12" width="6" height="1" fill="#7C5618" />
      {/* Блик и чеканка */}
      <rect x="4" y="4" width="2" height="2" fill="#FFF3C4" />
      <rect x="7" y="5" width="2" height="6" fill="#7C5618" />
      <rect x="6" y="6" width="1" height="4" fill="#C89438" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный меч воина */
export function SwordIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="11" y="1" width="3" height="3" fill="#3B2E26" />
      <rect x="12" y="2" width="1" height="1" fill="#E8E4DC" />
      <rect x="9" y="3" width="3" height="3" fill="#3B2E26" />
      <rect x="10" y="4" width="1" height="1" fill="#D4CFC4" />
      <rect x="7" y="5" width="3" height="3" fill="#3B2E26" />
      <rect x="8" y="6" width="1" height="1" fill="#E8E4DC" />
      <rect x="5" y="7" width="3" height="3" fill="#3B2E26" />
      <rect x="6" y="8" width="1" height="1" fill="#D4CFC4" />
      {/* Гарда */}
      <rect x="3" y="8" width="2" height="2" fill="#C89438" />
      <rect x="6" y="11" width="2" height="2" fill="#C89438" />
      <rect x="4" y="9" width="3" height="3" fill="#7C5618" />
      {/* Рукоять */}
      <rect x="2" y="11" width="3" height="3" fill="#3B2E26" />
      <rect x="3" y="12" width="1" height="1" fill="#8C5A2B" />
      <rect x="1" y="13" width="2" height="2" fill="#E3B857" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный посох мага */
export function StaffIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      {/* Кристалл */}
      <rect x="9" y="1" width="5" height="5" fill="#3B2E26" />
      <rect x="10" y="2" width="3" height="3" fill="#38558C" />
      <rect x="10" y="2" width="1" height="1" fill="#A9C4F5" />
      {/* Оправа */}
      <rect x="8" y="5" width="3" height="2" fill="#C89438" />
      {/* Древко */}
      <rect x="7" y="7" width="2" height="2" fill="#6B4423" />
      <rect x="5" y="9" width="2" height="2" fill="#6B4423" />
      <rect x="3" y="11" width="2" height="2" fill="#6B4423" />
      <rect x="2" y="13" width="2" height="2" fill="#3B2E26" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный кинжал плута */
export function DaggerIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="10" y="2" width="3" height="3" fill="#3B2E26" />
      <rect x="11" y="3" width="1" height="1" fill="#E8E4DC" />
      <rect x="8" y="4" width="3" height="3" fill="#3B2E26" />
      <rect x="9" y="5" width="1" height="1" fill="#C8C4BC" />
      <rect x="6" y="6" width="3" height="3" fill="#3B2E26" />
      <rect x="7" y="7" width="1" height="1" fill="#E8E4DC" />
      {/* Гарда и рукоять */}
      <rect x="4" y="8" width="4" height="2" fill="#2F5D47" />
      <rect x="3" y="10" width="3" height="3" fill="#3B2E26" />
      <rect x="4" y="11" width="1" height="1" fill="#C89438" />
      <rect x="2" y="12" width="2" height="2" fill="#7C5618" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный мешок золота для сдачи лута */
export function LootSackIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="5" y="1" width="6" height="2" fill="#3B2E26" />
      <rect x="6" y="2" width="4" height="1" fill="#B07A45" />
      <rect x="5" y="3" width="6" height="2" fill="#C89438" />
      <rect x="3" y="5" width="10" height="8" fill="#3B2E26" />
      <rect x="4" y="13" width="8" height="2" fill="#3B2E26" />
      <rect x="4" y="6" width="8" height="7" fill="#8C5A2B" />
      <rect x="5" y="13" width="6" height="1" fill="#6B4423" />
      {/* Золотой знак на мешке */}
      <rect x="7" y="7" width="2" height="5" fill="#E3B857" />
      <rect x="6" y="8" width="4" height="3" fill="#C89438" />
      <rect x="7" y="8" width="1" height="1" fill="#FFF3C4" />
    </PixelSvg>
  );
}

/** 16x16 пиксельные стрелки обновления */
export function RefreshIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="4" y="2" width="7" height="2" fill="currentColor" />
      <rect x="10" y="1" width="2" height="5" fill="currentColor" />
      <rect x="12" y="3" width="2" height="2" fill="currentColor" />
      <rect x="2" y="4" width="2" height="4" fill="currentColor" />
      <rect x="12" y="8" width="2" height="4" fill="currentColor" />
      <rect x="5" y="12" width="7" height="2" fill="currentColor" />
      <rect x="4" y="10" width="2" height="5" fill="currentColor" />
      <rect x="2" y="11" width="2" height="2" fill="currentColor" />
    </PixelSvg>
  );
}

/** 16x16 пиксельный ромб предупреждения */
export function AlertPixelIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="7" y="1" width="2" height="2" fill="currentColor" />
      <rect x="5" y="3" width="6" height="2" fill="currentColor" />
      <rect x="3" y="5" width="10" height="6" fill="currentColor" />
      <rect x="5" y="11" width="6" height="2" fill="currentColor" />
      <rect x="7" y="13" width="2" height="2" fill="currentColor" />
      <rect x="7" y="5" width="2" height="4" fill="var(--bg-well)" />
      <rect x="7" y="10" width="2" height="2" fill="var(--bg-well)" />
    </PixelSvg>
  );
}

/** 16x16 чёткий 8-битный пиксельный восклицательный знак (!) */
export function ExclamationPixelIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="6" y="2" width="4" height="8" fill="currentColor" />
      <rect x="6" y="12" width="4" height="3" fill="currentColor" />
    </PixelSvg>
  );
}

/** 16x16 пиксельная печать чека */
export function ReceiptIcon(props: PixelIconProps) {
  return (
    <PixelSvg {...props}>
      <rect x="3" y="1" width="10" height="14" fill="#3B2E26" />
      <rect x="4" y="2" width="8" height="11" fill="#FAF4E8" />
      <rect x="5" y="4" width="6" height="1" fill="#564A42" />
      <rect x="5" y="6" width="4" height="1" fill="#564A42" />
      <rect x="5" y="8" width="6" height="1" fill="#1F6B40" />
      <rect x="5" y="10" width="5" height="1" fill="#1F6B40" />
      <rect x="4" y="13" width="2" height="1" fill="#FAF4E8" />
      <rect x="7" y="13" width="2" height="1" fill="#FAF4E8" />
      <rect x="10" y="13" width="2" height="1" fill="#FAF4E8" />
    </PixelSvg>
  );
}

export function CategoryIcon({
  category,
  size = 16,
  className,
}: {
  category: PixelCategoryIconKind;
  size?: number;
  className?: string;
}) {
  switch (category) {
    case 'potion':
      return <PotionIcon size={size} className={className} />;
    case 'scroll':
      return <ScrollIcon size={size} className={className} />;
    case 'gear':
      return <GearIcon size={size} className={className} />;
  }
}

export function ClassIcon({
  characterClass,
  size = 16,
  className,
}: {
  characterClass: PixelClassIconKind;
  size?: number;
  className?: string;
}) {
  switch (characterClass) {
    case 'fighter':
      return <SwordIcon size={size} className={className} />;
    case 'wizard':
      return <StaffIcon size={size} className={className} />;
    case 'rogue':
      return <DaggerIcon size={size} className={className} />;
  }
}
