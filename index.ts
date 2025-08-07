import express from 'express';
import { graphqlRequest } from './graphqlClient';
import { checkAndRefreshToken } from './create_token';

export const router = express.Router();

router.use(checkAndRefreshToken);
router.post('/get-cart', async (req, res) => {
    console.log('Received request to get cart with body:', req.body);
    const { cartId } = req.body;

    if (!cartId) {
        console.error('Cart ID is missing');
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    console.log('Making GraphQL request for checkoutId:', cartId);

    try {
        const response = await graphqlRequest(`
            query GetCheckout($checkoutId: ID!) {
                checkout(id: $checkoutId) {
                    id
                    lines {
                        id
                        quantity
                        variant {
                            id
                            name
                            pricing {
                                price {
                                    gross {
                                        amount
                                        currency
                                    }
                                }
                            }
                            sku
                        }
                    }
                    subtotalPrice {
                        gross {
                            amount
                            currency
                        }
                    }
                    totalPrice {
                        gross {
                            amount
                            currency
                        }
                    }
                    shippingPrice {
                        gross {
                            amount
                            currency
                        }
                    }
                    discount {
                        amount
                        currency
                    }
                }
            }
        `, { checkoutId: cartId });

        console.log('GraphQL response received:', JSON.stringify(response, null, 2));

        const checkout = response.checkout;

        if (!checkout) {
            console.error('Checkout not found for cartId:', cartId);
            return res.status(400).json({ error: 'Invalid or expired cart.' });
        }

        console.log('Processing checkout data:', checkout.id);

        const gokwikCart = {
            data: {
                cart: {
                    subtotal: checkout.subtotalPrice?.gross?.amount || 0,
                    discount_total: checkout.discount?.amount || 0,
                    shipping_total: checkout.shippingPrice?.gross?.amount || 0,
                    total: checkout.totalPrice?.gross?.amount || 0,
                    currency: checkout.totalPrice?.gross?.currency || 'INR',
                    wallet_credit_used: 0, 
                    membership_discount: 0,
                    items: checkout.lines.map((line: any) => ({
                        product_id: line.variant.id,
                        variant_id: line.variant.id,
                        sku: line.variant.sku,
                        total: line.quantity * line.variant.pricing.price.gross.amount,
                        title: line.variant.name,
                        quantity: line.quantity,
                    })),
                    discounts: checkout.discount ? [checkout.discount] : [],
                    available_payment_methods: [],
                    available_coupons: [],
                    available_shipping_methods: [],
                },
            },
        };

        console.log('Sending response:', JSON.stringify(gokwikCart, null, 2));
        res.status(200).json(gokwikCart);
    } catch (error) {
        console.error('Error retrieving cart:', error);
        console.error('Error details:', {
            message: error instanceof Error ? error.message : 'Unknown error',
            stack: error instanceof Error ? error.stack : undefined
        });
        
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while retrieving the cart.' });
    }
});

router.post('/set-shipping-address', async (req, res) => {
    const { cart_id, shipping_address, gst_no } = req.body;

    if (!cart_id) {
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    if (!shipping_address || !shipping_address.postal_code || !shipping_address.city || !shipping_address.state || !shipping_address.first_name || !shipping_address.last_name || !shipping_address.address || !shipping_address.email || !shipping_address.phone) {
        return res.status(400).json({ 
            error: 'Invalid address details.', 
            invalid_address_field: 'One or more required fields are missing in the shipping address.' 
        });
    }

    try {
        const response = await graphqlRequest(`
            mutation SetShippingAddress($checkoutId: ID!, $address: AddressInput!) {
                checkoutShippingAddressUpdate(checkoutId: $checkoutId, shippingAddress: $address) {
                    checkout {
                        id
                        subtotalPrice {
                            gross {
                                amount
                                currency
                            }
                        }
                        totalPrice {
                            gross {
                                amount
                                currency
                            }
                        }
                        shippingPrice {
                            gross {
                                amount
                                currency
                            }
                        }
                        lines {
                            id
                            quantity
                            variant {
                                id
                                sku
                                name
                                pricing {
                                    price {
                                        gross {
                                            amount
                                            currency
                                        }
                                    }
                                }
                            }
                        }
                        discount {
                            amount {
                                amount
                                currency
                            }
                        }
                    }
                    errors {
                        field
                        message
                    }
                }
            }
        `, {
            checkoutId: cart_id,
            address: {
                postalCode: shipping_address.postal_code,
                city: shipping_address.city,
                country: "IN", // Add country code for India
                countryArea: shipping_address.state,
                firstName: shipping_address.first_name,
                lastName: shipping_address.last_name,
                streetAddress1: shipping_address.address,
                email: shipping_address.email,
                phone: shipping_address.phone,
            },
        });

        const checkout = response.checkout;

        if (!checkout) {
            return res.status(400).json({ error: 'Invalid or expired cart.' });
        }

        const gokwikCart = {
            data: {
                cart: {
                    subtotal: checkout.subtotalPrice?.gross?.amount || 0,
                    discount_total: checkout.discount?.amount?.amount || 0,
                    shipping_total: checkout.shippingPrice?.gross?.amount || 0,
                    total: checkout.totalPrice?.gross?.amount || 0,
                    currency: checkout.totalPrice?.gross?.currency || 'INR',
                    wallet_credit_used: 0, 
                    membership_discount: 0,
                    items: checkout.lines.map((line: any) => ({
                        product_id: line.variant.id,
                        variant_id: line.variant.id,
                        sku: line.variant.sku,
                        total: line.quantity * line.variant.pricing.price.gross.amount,
                        title: line.variant.name,
                        quantity: line.quantity,
                    })),
                    discounts: checkout.discount ? [checkout.discount] : [],
                    available_payment_methods: [],
                    available_coupons: [],
                    available_shipping_methods: [],
                },
            },
        };

        res.status(200).json(gokwikCart);
    } catch (error) {
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while setting the shipping address.' });
    }
});

router.post('/set-shipping-option', async (req, res) => {
    const { cart_id, shipping_option } = req.body;

    if (!cart_id) {
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    if (!shipping_option) {
        return res.status(400).json({ error: 'Shipping option is required.' });
    }

    try {
        const response = await graphqlRequest(`
            mutation SetShippingOption($cartId: ID!, $shippingMethodId: ID!) {
                checkoutShippingMethodUpdate(checkoutId: $cartId, shippingMethodId: $shippingMethodId) {
                    checkout {
                        id
                        subtotal
                        discountTotal
                        shippingTotal
                        total
                        currency
                        lines {
                            id
                            quantity
                            merchandise {
                                ... on ProductVariant {
                                    id
                                    sku
                                    name
                                    price {
                                        amount
                                        currency
                                    }
                                }
                            }
                        }
                        selectedShippingMethod {
                            id
                            price
                            name
                        }
                        availableShippingMethods {
                            id
                            price
                            name
                        }
                        discounts {
                            amount
                            code
                            description
                            type
                        }
                        availableCoupons {
                            amount
                            code
                            description
                            type
                        }
                        availablePaymentMethods {
                            description
                            id
                            price
                        }
                    }
                }
            }
        `, {
            cartId: cart_id,
            shippingMethodId: shipping_option,
        });

        const cart = response.checkout;

        if (!cart) {
            return res.status(400).json({ error: 'Invalid or expired cart.' });
        }

        const gokwikCart = {
            data: {
                cart: {
                    subtotal: cart.subtotal,
                    discount_total: cart.discountTotal,
                    shipping_total: cart.shippingTotal,
                    total: cart.total,
                    currency: cart.currency,
                    items: cart.lines.map((line: any) => ({
                        product_id: line.merchandise.id,
                        variant_id: line.merchandise.id,
                        sku: line.merchandise.sku,
                        total: line.quantity * line.merchandise.price.amount,
                        title: line.merchandise.name,
                        quantity: line.quantity,
                    })),
                    selected_shipping_method: {
                        id: cart.selectedShippingMethod.id,
                        price: cart.selectedShippingMethod.price,
                        title: cart.selectedShippingMethod.name,
                        currency: cart.currency,
                    },
                    available_shipping_methods: cart.availableShippingMethods.map((method: any) => ({
                        id: method.id,
                        price: method.price,
                        title: method.name,
                        currency: cart.currency,
                    })),
                    discounts: cart.discounts,
                    available_coupons: cart.availableCoupons,
                    available_payment_methods: cart.availablePaymentMethods,
                },
            },
        };

        res.status(200).json(gokwikCart);
    } catch (error) {
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while setting the shipping option.' });
    }
});

router.post('/apply-discount', async (req, res) => {
    const { cart_id, discount_code } = req.body;

    if (!cart_id) {
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    if (!discount_code) {
        return res.status(400).json({ error: 'Discount code is required.' });
    }

    try {
        const response = await graphqlRequest(`
            mutation ApplyDiscount($cartId: ID!, $discountCode: String!) {
                checkoutDiscountCodeUpdate(checkoutId: $cartId, discountCode: $discountCode) {
                    checkout {
                        id
                        subtotal
                        discountTotal
                        shippingTotal
                        total
                        currency
                        lines {
                            id
                            quantity
                            merchandise {
                                ... on ProductVariant {
                                    id
                                    sku
                                    name
                                    price {
                                        amount
                                        currency
                                    }
                                }
                            }
                        }
                        discounts {
                            amount
                            code
                            description
                            type
                        }
                        availableCoupons {
                            amount
                            code
                            description
                            type
                        }
                    }
                    invalidCoupon
                }
            }
        `, {
            cartId: cart_id,
            discountCode: discount_code,
        });

        const cart = response.checkout;

        if (!cart) {
            return res.status(400).json({ error: 'Invalid or expired cart.' });
        }

        if (response.invalidCoupon) {
            return res.status(200).json({
                data: cart,
                invalid_coupon: response.invalidCoupon,
            });
        }

        const gokwikCart = {
            data: {
                cart: {
                    subtotal: cart.subtotal,
                    discount_total: cart.discountTotal,
                    shipping_total: cart.shippingTotal,
                    total: cart.total,
                    currency: cart.currency,
                    items: cart.lines.map((line: any) => ({
                        product_id: line.merchandise.id,
                        variant_id: line.merchandise.id,
                        sku: line.merchandise.sku,
                        total: line.quantity * line.merchandise.price.amount,
                        title: line.merchandise.name,
                        quantity: line.quantity,
                    })),
                    discounts: cart.discounts,
                    available_coupons: cart.availableCoupons,
                },
            },
        };

        res.status(200).json(gokwikCart);
    } catch (error) {
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while applying the discount.' });
    }
});

router.post('/remove-discount', async (req, res) => {
    const { cart_id, discount_code } = req.body;

    if (!cart_id) {
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    if (!discount_code) {
        return res.status(400).json({ error: 'Discount code is required.' });
    }

    try {
        const response = await graphqlRequest(`
            mutation RemoveDiscount($cartId: ID!, $discountCode: String!) {
                checkoutDiscountCodeUpdate(checkoutId: $cartId, discountCode: "") {
                    checkout {
                        id
                        subtotal
                        discountTotal
                        shippingTotal
                        total
                        currency
                        lines {
                            id
                            quantity
                            merchandise {
                                ... on ProductVariant {
                                    id
                                    sku
                                    name
                                    price {
                                        amount
                                        currency
                                    }
                                }
                            }
                        }
                        discounts {
                            amount
                            code
                            description
                            type
                        }
                        availableCoupons {
                            amount
                            code
                            description
                            type
                        }
                    }
                    invalidCoupon
                }
            }
        `, {
            cartId: cart_id,
            discountCode: discount_code,
        });

        const cart = response.checkout;

        if (!cart) {
            return res.status(400).json({ error: 'Invalid or expired cart.' });
        }

        if (response.invalidCoupon) {
            return res.status(200).json({
                data: cart,
                invalid_coupon: response.invalidCoupon,
            });
        }

        const gokwikCart = {
            data: {
                cart: {
                    subtotal: cart.subtotal,
                    discount_total: cart.discountTotal,
                    shipping_total: cart.shippingTotal,
                    total: cart.total,
                    currency: cart.currency,
                    items: cart.lines.map((line: any) => ({
                        product_id: line.merchandise.id,
                        variant_id: line.merchandise.id,
                        sku: line.merchandise.sku,
                        total: line.quantity * line.merchandise.price.amount,
                        title: line.merchandise.name,
                        quantity: line.quantity,
                    })),
                    discounts: cart.discounts,
                    available_coupons: cart.availableCoupons,
                },
            },
        };

        res.status(200).json(gokwikCart);
    } catch (error) {
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while removing the discount.' });
    }
});

router.post('/get-all-discount', async (req, res) => {
    const { cart_id } = req.body;

    if (!cart_id) {
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    try {

        const response = await graphqlRequest(`
            query GetAvailableDiscounts($cartId: ID!) {
                availableDiscounts(cartId: $cartId) {
                    id
                    code
                    description
                    amount
                    type
                    tnc
                }
            }
        `, { cartId: cart_id });

        const discounts = response.availableDiscounts;

        const gokwikDiscounts = {
            data: discounts.map((discount: any) => ({
                id: discount.id,
                code: discount.code,
                description: discount.description,
                amount: discount.amount,
                type: discount.type,
                tnc: discount.tnc,
            })),
        };

        res.status(200).json(gokwikDiscounts);
    } catch (error) {
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while retrieving discounts.' });
    }
});

router.post('/place-order', async (req, res) => {
    const {
        cart_id,
        payment_details,
        shipping_address,
        billing_address,
        customer_phone,
        meta_data,
    } = req.body;

    if (!cart_id) {
        return res.status(400).json({ error: 'Cart ID is required.' });
    }

    try {
        const response = await graphqlRequest(`
            mutation CreateOrder(
                $cartId: ID!,
                $paymentDetails: PaymentInput!,
                $shippingAddress: AddressInput!,
                $billingAddress: AddressInput!,
                $customerPhone: String,
                $metaData: MetaDataInput
            ) {
                createOrder(
                    cartId: $cartId,
                    paymentDetails: $paymentDetails,
                    shippingAddress: $shippingAddress,
                    billingAddress: $billingAddress,
                    customerPhone: $customerPhone,
                    metaData: $metaData
                ) {
                    status
                    orderId
                }
            }
        `, {
            cartId: cart_id,
            paymentDetails: payment_details,
            shippingAddress: shipping_address,
            billingAddress: billing_address,
            customerPhone: customer_phone,
            metaData: meta_data,
        });

        const { status, orderId } = response.createOrder;

        res.status(200).json({ status, order_id: orderId });
    } catch (error) {
        if (error instanceof Error && error.message.includes('invalid access_token')) {
            return res.status(401).json({ error: 'Invalid or expired access token.' });
        }
        res.status(500).json({ error: 'An error occurred while creating the order.' });
    }
});

export default router;