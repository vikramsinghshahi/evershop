import { CheckboxField } from '@components/common/form/CheckboxField.js';
import { _ } from '@evershop/evershop/lib/locale/translate/_';
import React from 'react';

interface FirstOrderConditionProps {
  coupon?: {
    userCondition?: {
      firstOrder?: boolean | null;
    } | null;
  } | null;
}

export default function FirstOrderCondition({
  coupon
}: FirstOrderConditionProps) {
  return (
    <CheckboxField
      name="user_condition.first_order"
      label={_('First order only')}
      defaultValue={coupon?.userCondition?.firstOrder === true}
      helperText={_(
        'The customer must be logged in and must not already have an order. A cancelled unpaid order does not count. After payment, the coupon cannot be used again.'
      )}
    />
  );
}

export const layout = {
  areaId: 'couponEditRight',
  sortOrder: 40
};

export const query = `
  query Query {
    coupon(id: getContextValue('couponId', null)) {
      userCondition {
        firstOrder
      }
    }
  }
`;
