import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapSarvamResultToCart } from '../src/services/cartFieldMapper.js';

describe('mapSarvamResultToCart', () => {
  it('maps snake_case and nested Sarvam fields, parses INR strings, and keeps missing as null', () => {
    const mapped = mapSarvamResultToCart(
      {
        discounted_items_total: '₹189',
        fees: {
          handling_charge: 'Rs. 14',
          surge_charge: '30.00',
          delivery_charge: 'FREE',
        },
        grand_total: 233,
        surge_waiver_threshold: '₹499',
        offer_conditions: ['Add ₹310 more to waive surge fee'],
        store_name: 'Blinkit',
      },
      {
        discounted_items_total: { confidence: 0.98, sources: [{ page_num: 1 }] },
        grand_total: { confidence: 0.99, sources: [] },
      }
    );

    assert.equal(mapped.fields.originalItemsTotal, null);
    assert.equal(mapped.fields.discountedItemsTotal, 189);
    assert.equal(mapped.fields.handlingCharge, 14);
    assert.equal(mapped.fields.surgeCharge, 30);
    assert.equal(mapped.fields.deliveryCharge, 0);
    assert.equal(mapped.fields.otherFees, null);
    assert.equal(mapped.fields.grandTotal, 233);
    assert.equal(mapped.fields.surgeWaiverThreshold, 499);
    assert.equal(mapped.fields.freeDeliveryThreshold, null);
    assert.equal(mapped.fields.advertisedSavings, null);
    assert.equal(mapped.fields.offerConditions, 'Add ₹310 more to waive surge fee');

    assert.equal(mapped.annotations.discountedItemsTotal.confidence, 0.98);
    assert.equal(mapped.unmappedFields.store_name, 'Blinkit');
    assert.ok(mapped.fieldWarnings.some((w) => /FREE/.test(w)));
  });

  it('keeps unparseable or negative values as null and warns instead of fabricating', () => {
    const mapped = mapSarvamResultToCart({
      grand_total: 'invalid price',
      surge_charge: -30,
      delivery_charge: 'N/A',
    });

    assert.equal(mapped.fields.grandTotal, null);
    assert.equal(mapped.fields.surgeCharge, null);
    assert.equal(mapped.fields.deliveryCharge, null);
    assert.ok(mapped.fieldWarnings.length >= 2);
  });
});
