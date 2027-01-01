'use client';

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { cn } from 'cn';

const Menu = MenuPrimitive.Root;
const MenuTrigger = MenuPrimitive.Trigger;

function MenuContent({ className, children, ...props }: MenuPrimitive.Popup.Props) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner align="end" sideOffset={6} className="z-50 outline-none">
        <MenuPrimitive.Popup
          className={cn(
            'min-w-44 rounded-xl border bg-popover p-1.5 text-sm text-popover-foreground shadow-lg outline-none',
            className,
          )}
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

const menuItemClass =
  'flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 outline-none select-none data-highlighted:bg-accent [&_svg]:size-4 [&_svg]:text-muted-foreground';

function MenuItem({
  className,
  destructive,
  ...props
}: Omit<MenuPrimitive.Item.Props, 'className'> & { className?: string; destructive?: boolean }) {
  return (
    <MenuPrimitive.Item
      className={cn(menuItemClass, destructive && 'text-destructive data-highlighted:bg-destructive/10', className)}
      {...props}
    />
  );
}

export { Menu, MenuContent, MenuItem, MenuTrigger };
