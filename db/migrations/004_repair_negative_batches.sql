-- phase 0 repair: quantities driven below zero by the old allocation bug
update batches set qty_on_hand = 0 where qty_on_hand < 0;
