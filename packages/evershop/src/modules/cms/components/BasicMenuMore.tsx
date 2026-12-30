import {
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuTrigger
} from '@components/common/ui/NavigationMenu.js';
import { _ } from '@evershop/evershop/lib/locale/translate/_';
import { cn } from '@evershop/evershop/lib/util/cn';
import { ChevronDown } from 'lucide-react';
import React from 'react';
import './BasicMenuMore.scss';

interface MoreLink {
  id: string;
  name: string;
  url: string;
  newTab?: boolean;
  nofollow?: boolean;
  noReferrer?: boolean;
}

interface MoreItem extends MoreLink {
  children: MoreLink[];
}

const TRIGGER_CLASS =
  'evershop-basic-menu__trigger evershop-basic-menu__more-trigger whitespace-nowrap justify-center bg-transparent hover:bg-transparent focus:bg-transparent data-open:bg-transparent data-popup-open:bg-transparent';

function MoreAnchor({
  link,
  rel,
  active,
  nested
}: {
  link: MoreLink;
  rel?: string;
  active: boolean;
  nested?: boolean;
}) {
  return (
    <NavigationMenuLink
      href={link.url}
      target={link.newTab ? '_blank' : undefined}
      rel={rel}
      data-active={active}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'evershop-basic-menu__more-link',
        nested && 'evershop-basic-menu__more-link--nested'
      )}
    >
      <span>{link.name}</span>
    </NavigationMenuLink>
  );
}

/**
 * The desktop menu items that do not fit in the row. An item with its own
 * dropdown is listed here with its sub-items beneath it.
 */
export function BasicMenuMore({
  items,
  isActive,
  relFor
}: {
  items: MoreItem[];
  isActive: (url: string) => boolean;
  relFor: (link: MoreLink) => string | undefined;
}) {
  const active = items.some(
    (item) =>
      isActive(item.url) || item.children.some((child) => isActive(child.url))
  );
  return (
    <>
      <li
        className="evershop-basic-menu__more-sizer"
        data-menu-more-sizer=""
        aria-hidden="true"
      >
        <span
          className={cn(
            'inline-flex h-9 w-max items-center px-4 py-2 text-sm',
            TRIGGER_CLASS,
            'font-semibold'
          )}
        >
          {_('More')} <ChevronDown className="relative top-px ml-1 size-3" />
        </span>
      </li>
      {items.length > 0 && (
        <NavigationMenuItem
          value="evershop-basic-menu-more"
          className="evershop-basic-menu__item evershop-basic-menu__more shrink-0"
        >
          <NavigationMenuTrigger className={TRIGGER_CLASS} data-active={active}>
            {_('More')}
          </NavigationMenuTrigger>
          <NavigationMenuContent className="evershop-basic-menu__more-content">
            <ul className="evershop-basic-menu__more-list">
              {items.map((item) => (
                <li key={item.id}>
                  <MoreAnchor
                    link={item}
                    rel={relFor(item)}
                    active={isActive(item.url)}
                  />
                  {item.children.length > 0 && (
                    <ul className="evershop-basic-menu__more-nested">
                      {item.children.map((child) => (
                        <li key={child.id}>
                          <MoreAnchor
                            link={child}
                            rel={relFor(child)}
                            active={isActive(child.url)}
                            nested
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </NavigationMenuContent>
        </NavigationMenuItem>
      )}
    </>
  );
}
