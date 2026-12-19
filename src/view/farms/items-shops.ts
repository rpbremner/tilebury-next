/* Trade items from shops and offices: the Shop (besides the fiddle, in items-fiddle.ts), the
   Office Tower and the Shopping Mall. Each group is drawn in its own file:
   - items-shops-shop.ts: the deck of cards, the astronaut gnome and the recalled soda;
   - items-shops-office.ts: the drum machine, the stock certificates, the non-compete, the lunar
     deed and the cracked laptop;
   - items-shops-mall.ts: the designer handbag, the kiddie rocket ride and the mannequin permit;
   - items-shops-kit.ts: the shared pieces (a frame on the sheep's back, icon helpers).
   See items.ts and item-model.ts. */
import type { ItemArt } from './item-model.ts';
import { MALL_ITEMS } from './items-shops-mall.ts';
import { OFFICE_ITEMS } from './items-shops-office.ts';
import { SHOP_ITEMS } from './items-shops-shop.ts';

export const SHOPS_ITEMS: readonly ItemArt[] = [...SHOP_ITEMS, ...OFFICE_ITEMS, ...MALL_ITEMS];
