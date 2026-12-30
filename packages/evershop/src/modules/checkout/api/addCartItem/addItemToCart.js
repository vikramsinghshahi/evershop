import { select } from '@evershop/postgres-query-builder';
import { translate } from '../../../../lib/locale/translate/translate.js';
import { pool } from '../../../../lib/postgres/connection.js';
import {
  INVALID_PAYLOAD,
  INTERNAL_SERVER_ERROR,
  OK
} from '../../../../lib/util/httpStatus.js';
import { setContextValue } from '../../../graphql/services/contextHelper.js';
import { PrintScaleError } from '../../../fabric/services/printScale.js';
import { resolveFabricCartOptions } from '../../../fabric/services/printDesignFile.js';
import { printFeeForProduct } from '../../../fabric/services/shopCurrencyRates.js';
import { getCartByUUID } from '../../services/getCartByUUID.js';
import { saveCart } from '../../services/saveCart.js';

export default async (request, response, next) => {
  try {
    const cartId = request.params.cart_id;
    const { sku, qty } = request.body;
    const cart = await getCartByUUID(cartId); // Cart object

    // If the cart is not found, respond with 400
    if (!cart) {
      response.status(INVALID_PAYLOAD);
      response.json({
        error: {
          status: INVALID_PAYLOAD,
          message: translate('Invalid cart id')
        }
      });
      return;
    }

    // Load the product by sku
    const product = await select()
      .from('product')
      .where('sku', '=', sku)
      .and('status', '=', 1)
      .load(pool);

    if (!product) {
      response.status(INVALID_PAYLOAD);
      response.json({
        error: {
          status: INVALID_PAYLOAD,
          message: translate('Product not found')
        }
      });
      return;
    }

    let printConfiguration = null;
    try {
      printConfiguration = await resolveFabricCartOptions(product.sku, {
        scale: request.body?.scale,
        design: request.body?.design,
        mode: request.body?.mode,
        printFee: printFeeForProduct(product),
        orderSize: request.body?.orderSize,
        priceLinear: product.price,
        priceTestSwatch: product.price_test_swatch,
        priceBigSwatch: product.price_big_swatch
      });
    } catch (scaleError) {
      if (scaleError instanceof PrintScaleError) {
        response.status(INVALID_PAYLOAD);
        response.json({
          error: {
            status: INVALID_PAYLOAD,
            message: scaleError.message
          }
        });
        return;
      }
      throw scaleError;
    }

    // If everything is fine, add the product to the cart
    const item = await cart.addItem(product.product_id, parseInt(qty, 10), {
      request,
      printConfiguration
    });
    await saveCart(cart);
    response.status(OK);
    response.$body = {
      data: {
        item: item.export(),
        count: cart.getData('total_qty'),
        cartId: cart.getData('uuid')
      }
    };
    next();
  } catch (error) {
    response.status(INTERNAL_SERVER_ERROR);
    response.json({
      error: {
        status: INTERNAL_SERVER_ERROR,
        message: error.message
      }
    });
  }
};
