export interface OrderRequest {
  idempotency_key: string;
  adventurer_id: number;
  item_id: number;
  quantity: number;
}

export interface OrderReceipt {
  order_id: string;
  status: 'paid';
  adventurer_id: number;
  item_id: number;
  quantity: number;
  unit_price_gp: number;
  subtotal_gp: number;
  discount_gp: number;
  total_gp: number;
  gold_pieces: number;
  stock: number;
}

export interface OrderReceiptView {
  receipt: OrderReceipt;
  itemName: string;
}

export interface PriceBreakdown {
  unitPriceGp: string;
  quantity: number;
  subtotalGp: string;
  discountGp: string;
  totalGp: string;
  hasDiscountTier: boolean;
  zeroSavingsDueToRounding: boolean;
}
