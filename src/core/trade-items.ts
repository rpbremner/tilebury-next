import { BT, type BuildingType } from './catalog.ts';

export type Lean = 'music' | 'money' | 'space' | 'weird';

export interface TradeItem {
  readonly id: string;
  readonly partnerType: BuildingType;
  readonly name: string;
  readonly lean: Lean;
  readonly stage: 'Early' | 'Grown';
  readonly note: string;
}

// IDs are permanent. The barn and news read the wording here, not from saved copies.
export const TRADE_ITEMS: readonly TradeItem[] = [
  { id: 'secondhand-fiddle', partnerType: BT.SHOP, name: 'Secondhand Fiddle', lean: 'music', stage: 'Early',
    note: 'Pawn tag: "Sold by the bride, the morning after. No returns."' },
  { id: 'back-room-deck', partnerType: BT.SHOP, name: 'Back-Room Deck of Cards', lean: 'money', stage: 'Early',
    note: `Clerk's warning: "Don't play the dentist with it. He already knows."` },
];

const byId = new Map(TRADE_ITEMS.map(item => [item.id, item]));

export function tradeItem(id: string): TradeItem {
  const item = byId.get(id);
  if (!item) throw new RangeError(`Unknown trade item: ${id}`);
  return item;
}
