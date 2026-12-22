import * as coreFlows from "@medusajs/core-flows"
// These steps are not exported from the package
import { updateOrderClaimsStep } from "../../../../packages/core/core-flows/dist/order/steps/claim/update-order-claims"
import { updateOrderExchangesStep } from "../../../../packages/core/core-flows/dist/order/steps/exchange/update-order-exchanges"
import { updateRbacRolePoliciesStep } from "../../../../packages/core/core-flows/dist/rbac/steps/update-rbac-role-policies"
import { upsertStockLocationAddressesStep } from "../../../../packages/core/core-flows/dist/stock-location/steps/upsert-stock-location-addresses"
import { updateGiftCardsStep } from "@medusajs/loyalty-plugin/workflows"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { Modules } from "@medusajs/utils"
import {
  createStep,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/workflows-sdk"

jest.setTimeout(100000)

const failStep = createStep("step-compensation-fail", async () => {
  throw new Error("Failing after the step under test")
})

/**
 * Runs the step followed by a step that always fails, so that the step under
 * test is compensated.
 */
const createFailingWorkflow = (name: string, step: any) =>
  createWorkflow(`step-compensation-${name}`, (input: any) => {
    step(input)
    failStep()
    return new WorkflowResponse(void 0)
  })

type Case = {
  name: string
  step: any
  module: string
  /** Creates the record and returns its ID */
  seed: (service: any, metadata: any) => Promise<{ id: string }>
  /** Reads the record, defaults to `service[retrieve](id)` */
  retrieve: string
  config?: Record<string, any>
  /** Shape of the step's input */
  input: "selector" | "array" | ((id: string, update: any) => any)
  /** Updates of fields other than metadata. Each one is tested on its own. */
  updates: Record<string, any>[]
  hasMetadata?: boolean
}

const address = { address_1: "Main St 1", country_code: "dk" }

const label = (number: string) => ({
  id: `fulla_${number}`,
  tracking_number: number,
  tracking_url: `https://track.test/${number}`,
  label_url: `https://label.test/${number}`,
})

const cases: Case[] = [
  {
    name: "customers",
    step: coreFlows.updateCustomersStep,
    module: Modules.CUSTOMER,
    seed: (s, metadata) =>
      s.createCustomers({
        email: "before@test.com",
        first_name: "Jane",
        last_name: "Doe",
        phone: "123",
        company_name: "Acme",
        metadata,
      }),
    retrieve: "retrieveCustomer",
    input: "selector",
    updates: [{ email: "after@test.com" }, { company_name: "Other" }],
  },
  {
    name: "customer-groups",
    step: coreFlows.updateCustomerGroupsStep,
    module: Modules.CUSTOMER,
    seed: (s, metadata) => s.createCustomerGroups({ name: "VIP", metadata }),
    retrieve: "retrieveCustomerGroup",
    input: "selector",
    updates: [{ name: "Other" }],
  },
  {
    name: "customer-addresses",
    step: coreFlows.updateCustomerAddressesStep,
    module: Modules.CUSTOMER,
    seed: async (s, metadata) => {
      const customer = await s.createCustomers({ email: "a@test.com" })
      return await s.createCustomerAddresses({
        ...address,
        customer_id: customer.id,
        metadata,
      })
    },
    retrieve: "retrieveCustomerAddress",
    input: "selector",
    updates: [{ address_1: "Other" }],
  },
  {
    name: "regions",
    step: coreFlows.updateRegionsStep,
    module: Modules.REGION,
    seed: (s, metadata) =>
      s.createRegions({
        name: "Europe",
        currency_code: "eur",
        countries: ["dk", "se"],
        metadata,
      }),
    retrieve: "retrieveRegion",
    config: { relations: ["countries"] },
    input: "selector",
    updates: [
      { name: "Other" },
      { currency_code: "usd" },
      { countries: ["dk", "no"] },
      { automatic_taxes: false },
    ],
  },
  {
    name: "sales-channels",
    step: coreFlows.updateSalesChannelsStep,
    module: Modules.SALES_CHANNEL,
    seed: (s, metadata) =>
      s.createSalesChannels({
        name: "Web",
        description: "Website",
        is_disabled: true,
        metadata,
      }),
    retrieve: "retrieveSalesChannel",
    input: "selector",
    updates: [
      { name: "Other" },
      { description: "Other" },
      { is_disabled: false },
    ],
  },
  {
    name: "stock-locations",
    step: coreFlows.updateStockLocationsStep,
    module: Modules.STOCK_LOCATION,
    seed: (s, metadata) =>
      s.createStockLocations({ name: "Warehouse", address, metadata }),
    retrieve: "retrieveStockLocation",
    config: { relations: ["address"] },
    input: "selector",
    updates: [{ name: "Other" }, { address: { ...address, city: "Other" } }],
  },
  {
    name: "stock-location-addresses",
    step: upsertStockLocationAddressesStep,
    module: Modules.STOCK_LOCATION,
    seed: (s, metadata) =>
      s.upsertStockLocationAddresses({ ...address, metadata }),
    retrieve: "retrieveStockLocationAddress",
    input: "array",
    updates: [{ address_1: "Other", country_code: "se" }],
  },
  {
    name: "return-reasons",
    step: coreFlows.updateReturnReasonsStep,
    module: Modules.ORDER,
    seed: (s, metadata) =>
      s.createReturnReasons({
        value: "damaged",
        label: "Damaged",
        description: "Arrived broken",
        metadata,
      }),
    retrieve: "retrieveReturnReason",
    input: "selector",
    updates: [{ label: "Other" }, { value: "other" }],
  },
  {
    name: "refund-reasons",
    step: coreFlows.updateRefundReasonsStep,
    module: Modules.PAYMENT,
    seed: (s, metadata) =>
      s.createRefundReasons({ label: "Late", code: "late", metadata }),
    retrieve: "retrieveRefundReason",
    input: "array",
    updates: [{ label: "Other" }],
  },
  {
    name: "payment-collections",
    step: coreFlows.updatePaymentCollectionStep,
    module: Modules.PAYMENT,
    seed: (s, metadata) =>
      s.createPaymentCollections({
        currency_code: "usd",
        amount: 100,
        metadata,
      }),
    retrieve: "retrievePaymentCollection",
    input: "selector",
    updates: [
      { amount: 50 },
      { amount: { value: "50", precision: 20 } },
      { currency_code: "eur" },
    ],
  },
  {
    name: "stores",
    step: coreFlows.updateStoresStep,
    module: Modules.STORE,
    seed: (s, metadata) =>
      s.createStores({
        name: "Store",
        supported_currencies: [
          { currency_code: "usd", is_default: true },
          { currency_code: "eur" },
        ],
        metadata,
      }),
    retrieve: "retrieveStore",
    input: "selector",
    updates: [{ name: "Other" }, { default_region_id: "reg_other" }],
  },
  {
    name: "product-categories",
    step: coreFlows.updateProductCategoriesStep,
    module: Modules.PRODUCT,
    seed: (s, metadata) =>
      s.createProductCategories({ name: "Shirts", is_active: true, metadata }),
    retrieve: "retrieveProductCategory",
    input: "selector",
    updates: [{ name: "Other" }, { is_active: false }],
  },
  {
    name: "product-collections",
    step: coreFlows.updateCollectionsStep,
    module: Modules.PRODUCT,
    seed: (s, metadata) =>
      s.createProductCollections({ title: "Summer", metadata }),
    retrieve: "retrieveProductCollection",
    input: "selector",
    updates: [{ title: "Other" }],
  },
  {
    name: "product-tags",
    step: coreFlows.updateProductTagsStep,
    module: Modules.PRODUCT,
    seed: (s, metadata) => s.createProductTags({ value: "tag", metadata }),
    retrieve: "retrieveProductTag",
    input: "selector",
    updates: [{ value: "other" }],
  },
  {
    name: "product-types",
    step: coreFlows.updateProductTypesStep,
    module: Modules.PRODUCT,
    seed: (s, metadata) => s.createProductTypes({ value: "type", metadata }),
    retrieve: "retrieveProductType",
    input: "selector",
    updates: [{ value: "other" }],
  },
  {
    name: "product-options",
    step: coreFlows.updateProductOptionsStep,
    module: Modules.PRODUCT,
    seed: (s, metadata) =>
      s.createProductOptions({ title: "Size", values: ["S", "M"], metadata }),
    retrieve: "retrieveProductOption",
    input: "selector",
    updates: [{ title: "Other" }],
  },
  {
    name: "product-option-values",
    step: coreFlows.updateProductOptionValuesStep,
    module: Modules.PRODUCT,
    seed: async (s, metadata) => {
      const option = await s.createProductOptions({
        title: "Size",
        values: ["S"],
      })
      const value = option.values[0]
      await s.updateProductOptionValues(value.id, { metadata })
      return value
    },
    retrieve: "retrieveProductOptionValue",
    input: (id, update) => ({ id, update }),
    updates: [{ value: "Other" }],
  },
  {
    name: "product-variants",
    step: coreFlows.updateProductVariantsStep,
    module: Modules.PRODUCT,
    seed: async (s, metadata) => {
      const product = await s.createProducts({
        title: "Shirt",
        options: [{ title: "Size", values: ["S"] }],
        variants: [{ title: "S", sku: "s", options: { Size: "S" }, metadata }],
      })
      return product.variants[0]
    },
    retrieve: "retrieveProductVariant",
    input: "selector",
    updates: [{ title: "Other" }, { sku: "other" }],
  },
  {
    name: "product-variants-batch",
    step: coreFlows.updateProductVariantsStep,
    module: Modules.PRODUCT,
    seed: async (s, metadata) => {
      const product = await s.createProducts({
        title: "Shirt",
        options: [{ title: "Size", values: ["S"] }],
        variants: [{ title: "S", sku: "s", options: { Size: "S" }, metadata }],
      })
      return product.variants[0]
    },
    retrieve: "retrieveProductVariant",
    input: (id, update) => ({ product_variants: [{ id, ...update }] }),
    updates: [{ title: "Other" }],
  },
  {
    name: "products",
    step: coreFlows.updateProductsStep,
    module: Modules.PRODUCT,
    seed: (s, metadata) => s.createProducts({ title: "Shirt", metadata }),
    retrieve: "retrieveProduct",
    input: "selector",
    updates: [{ title: "Other" }],
  },
  {
    name: "tax-regions",
    step: coreFlows.updateTaxRegionsStep,
    module: Modules.TAX,
    seed: (s, metadata) => s.createTaxRegions({ country_code: "dk", metadata }),
    retrieve: "retrieveTaxRegion",
    input: "array",
    updates: [{ provider_id: "tp_system" }],
  },
  {
    name: "tax-rates",
    step: coreFlows.updateTaxRatesStep,
    module: Modules.TAX,
    seed: async (s, metadata) => {
      const region = await s.createTaxRegions({ country_code: "dk" })
      return await s.createTaxRates({
        tax_region_id: region.id,
        name: "VAT",
        code: "vat",
        rate: 25,
        metadata,
      })
    },
    retrieve: "retrieveTaxRate",
    input: "selector",
    updates: [{ name: "Other" }, { rate: 10 }],
  },
  {
    name: "shipping-profiles",
    step: coreFlows.updateShippingProfilesStep,
    module: Modules.FULFILLMENT,
    seed: (s, metadata) =>
      s.createShippingProfiles({ name: "Default", type: "default", metadata }),
    retrieve: "retrieveShippingProfile",
    input: "selector",
    updates: [{ name: "Other" }],
  },
  {
    name: "service-zones",
    step: coreFlows.updateServiceZonesStep,
    module: Modules.FULFILLMENT,
    seed: async (s, metadata) => {
      const set = await s.createFulfillmentSets({ name: "Set", type: "ship" })
      return await s.createServiceZones({
        name: "Zone",
        fulfillment_set_id: set.id,
        geo_zones: [{ type: "country", country_code: "dk" }],
        metadata,
      })
    },
    retrieve: "retrieveServiceZone",
    config: { relations: ["geo_zones"] },
    input: "selector",
    updates: [{ name: "Other" }],
    hasMetadata: false,
  },
  {
    name: "inventory-items",
    step: coreFlows.updateInventoryItemsStep,
    module: Modules.INVENTORY,
    seed: (s, metadata) =>
      s.createInventoryItems({ sku: "sku", title: "Item", metadata }),
    retrieve: "retrieveInventoryItem",
    input: "array",
    updates: [{ title: "Other" }],
  },
  {
    name: "reservations",
    step: coreFlows.updateReservationsStep,
    module: Modules.INVENTORY,
    seed: async (s, metadata) => {
      const item = await s.createInventoryItems({ sku: "sku" })
      await s.createInventoryLevels({
        inventory_item_id: item.id,
        location_id: "loc",
        stocked_quantity: 10,
      })
      return await s.createReservationItems({
        inventory_item_id: item.id,
        location_id: "loc",
        quantity: 2,
        description: "Before",
        metadata,
      })
    },
    retrieve: "retrieveReservationItem",
    input: "array",
    updates: [{ description: "Other" }, { quantity: 5 }],
  },
  {
    name: "users",
    step: coreFlows.updateUsersStep,
    module: Modules.USER,
    seed: (s, metadata) =>
      s.createUsers({ email: "u@test.com", first_name: "Jane", metadata }),
    retrieve: "retrieveUser",
    input: "array",
    updates: [{ first_name: "Other" }],
  },
  {
    name: "api-keys",
    step: coreFlows.updateApiKeysStep,
    module: Modules.API_KEY,
    seed: (s) =>
      s.createApiKeys({
        title: "Key",
        type: "publishable",
        created_by: "test",
      }),
    retrieve: "retrieveApiKey",
    input: "selector",
    updates: [{ title: "Other" }],
    hasMetadata: false,
  },
  {
    name: "price-preferences",
    step: coreFlows.updatePricePreferencesStep,
    module: Modules.PRICING,
    seed: (s) =>
      s.createPricePreferences({
        attribute: "currency_code",
        value: "xyz",
        is_tax_inclusive: true,
      }),
    retrieve: "retrievePricePreference",
    input: "selector",
    updates: [{ is_tax_inclusive: false }],
    hasMetadata: false,
  },
  {
    name: "campaigns",
    step: coreFlows.updateCampaignsStep,
    module: Modules.PROMOTION,
    seed: (s) =>
      s.createCampaigns({
        name: "Campaign",
        campaign_identifier: "campaign",
        description: "Before",
      }),
    retrieve: "retrieveCampaign",
    input: "array",
    updates: [{ name: "Other" }],
    hasMetadata: false,
  },
  {
    name: "orders",
    step: coreFlows.updateOrdersStep,
    module: Modules.ORDER,
    seed: (s, metadata) =>
      s.createOrders({
        email: "before@test.com",
        currency_code: "usd",
        shipping_address: address,
        metadata,
      }),
    retrieve: "retrieveOrder",
    config: { relations: ["shipping_address"] },
    input: "selector",
    updates: [
      { email: "after@test.com" },
      { shipping_address: { ...address, city: "Other" } },
    ],
  },
  {
    name: "order-shipping-methods",
    step: coreFlows.updateOrderShippingMethodsStep,
    module: Modules.ORDER,
    seed: async (s, metadata) => {
      const order = await s.createOrders({
        currency_code: "usd",
        shipping_methods: [{ name: "Standard", amount: 10, metadata }],
      })
      return order.shipping_methods[0]
    },
    retrieve: "retrieveOrderShippingMethod",
    input: "array",
    updates: [{ name: "Other" }, { amount: 20 }],
  },
  {
    name: "order-claims",
    step: updateOrderClaimsStep,
    module: Modules.ORDER,
    seed: async (s, metadata) => {
      const order = await s.createOrders({ currency_code: "usd" })
      return await s.createOrderClaims({
        order_id: order.id,
        type: "refund",
        metadata,
      })
    },
    retrieve: "retrieveOrderClaim",
    input: "array",
    updates: [],
  },
  {
    name: "order-exchanges",
    step: updateOrderExchangesStep,
    module: Modules.ORDER,
    seed: async (s, metadata) => {
      const order = await s.createOrders({ currency_code: "usd" })
      return await s.createOrderExchanges({ order_id: order.id, metadata })
    },
    retrieve: "retrieveOrderExchange",
    input: "array",
    updates: [],
  },
  {
    name: "returns",
    step: coreFlows.updateReturnsStep,
    module: Modules.ORDER,
    seed: async (s, metadata) => {
      const order = await s.createOrders({ currency_code: "usd" })
      return await s.createReturns({ order_id: order.id, metadata })
    },
    retrieve: "retrieveReturn",
    input: "array",
    updates: [],
  },
  {
    name: "order-changes",
    step: coreFlows.updateOrderChangesStep,
    module: Modules.ORDER,
    seed: async (s, metadata) => {
      const order = await s.createOrders({ currency_code: "usd" })
      return await s.createOrderChange({ order_id: order.id, metadata })
    },
    retrieve: "retrieveOrderChange",
    input: "array",
    updates: [],
  },
  {
    name: "promotions",
    step: coreFlows.updatePromotionsStep,
    module: Modules.PROMOTION,
    seed: async (s, metadata) => {
      const [promotion] = await s.createPromotions([
        {
          code: "PROMO",
          type: "standard",
          status: "active",
          application_method: {
            type: "fixed",
            target_type: "order",
            value: 10,
            currency_code: "usd",
          },
          metadata,
        },
      ])
      return promotion
    },
    retrieve: "retrievePromotion",
    config: { relations: ["application_method"] },
    input: "array",
    updates: [{ code: "OTHER" }, { status: "inactive" }],
  },
  {
    name: "price-lists",
    step: coreFlows.updatePriceListsStep,
    module: Modules.PRICING,
    seed: async (s, metadata) => {
      const [list] = await s.createPriceLists([
        { title: "Sale", description: "Before", metadata },
      ])
      return list
    },
    retrieve: "retrievePriceList",
    input: "array",
    updates: [{ title: "Other" }],
  },
  {
    name: "shipping-options",
    step: coreFlows.upsertShippingOptionsStep,
    module: Modules.FULFILLMENT,
    seed: async (s, metadata) => {
      const set = await s.createFulfillmentSets({ name: "Set", type: "ship" })
      const zone = await s.createServiceZones({
        name: "Zone",
        fulfillment_set_id: set.id,
        geo_zones: [{ type: "country", country_code: "dk" }],
      })
      const profile = await s.createShippingProfiles({
        name: "Default",
        type: "default",
      })
      return await s.createShippingOptions({
        name: "Standard",
        price_type: "flat",
        service_zone_id: zone.id,
        shipping_profile_id: profile.id,
        provider_id: "manual_test-provider",
        type: { code: "std", label: "Std", description: "Standard" },
        metadata,
      })
    },
    retrieve: "retrieveShippingOption",
    input: "array",
    updates: [{ name: "Other" }],
  },
  {
    name: "carts",
    step: coreFlows.updateCartsStep,
    module: Modules.CART,
    seed: (s, metadata) =>
      s.createCarts({
        currency_code: "usd",
        email: "before@test.com",
        metadata,
      }),
    retrieve: "retrieveCart",
    input: "array",
    updates: [{ email: "after@test.com" }],
  },
  {
    name: "cart-line-items",
    step: coreFlows.updateLineItemsStep,
    module: Modules.CART,
    seed: async (s, metadata) => {
      const cart = await s.createCarts({ currency_code: "usd" })
      const [item] = await s.addLineItems(cart.id, [
        { title: "Item", quantity: 1, unit_price: 10, metadata },
      ])
      return item
    },
    retrieve: "retrieveLineItem",
    input: (id, data) => ({ items: [{ selector: { id }, data }] }),
    updates: [{ quantity: 2 }, { title: "Other" }],
  },
  {
    name: "cart-line-items-with-selector",
    step: coreFlows.updateLineItemsStepWithSelector,
    module: Modules.CART,
    seed: async (s, metadata) => {
      const cart = await s.createCarts({ currency_code: "usd" })
      const [item] = await s.addLineItems(cart.id, [
        { title: "Item", quantity: 1, unit_price: 10, metadata },
      ])
      return item
    },
    retrieve: "retrieveLineItem",
    input: (id, data) => ({ selector: { id }, data }),
    updates: [{ quantity: 2 }, { title: "Other" }, { subtitle: "Other" }],
  },
  {
    name: "cart-shipping-methods",
    step: coreFlows.updateShippingMethodsStep,
    module: Modules.CART,
    seed: async (s, metadata) => {
      const cart = await s.createCarts({ currency_code: "usd" })
      const [method] = await s.addShippingMethods(cart.id, [
        { name: "Standard", amount: 10, metadata },
      ])
      return method
    },
    retrieve: "retrieveShippingMethod",
    input: "array",
    updates: [{ name: "Other" }, { amount: 20 }],
  },
  {
    name: "rbac-roles",
    step: coreFlows.updateRbacRolesStep,
    module: Modules.RBAC,
    seed: (s, metadata) =>
      s.createRbacRoles({ name: "Editor", description: "Before", metadata }),
    retrieve: "retrieveRbacRole",
    input: "selector",
    updates: [{ name: "Other" }, { description: "Other" }],
  },
  {
    name: "rbac-policies",
    step: coreFlows.updateRbacPoliciesStep,
    module: Modules.RBAC,
    seed: (s, metadata) =>
      s.createRbacPolicies({
        key: "brand:read",
        resource: "brand",
        operation: "read",
        name: "Read brands",
        description: "Before",
        metadata,
      }),
    retrieve: "retrieveRbacPolicy",
    input: "selector",
    updates: [{ name: "Other" }, { operation: "UPDATE" }],
  },
  {
    name: "rbac-role-policies",
    step: updateRbacRolePoliciesStep,
    module: Modules.RBAC,
    seed: async (s, metadata) => {
      const role = await s.createRbacRoles({ name: "Editor" })
      const [policy] = await s.createRbacPolicies([
        { key: "brand:read", resource: "brand", operation: "read" },
        {
          id: "rpol_other",
          key: "brand:update",
          resource: "brand",
          operation: "update",
        },
      ])
      return await s.createRbacRolePolicies({
        role_id: role.id,
        policy_id: policy.id,
        metadata,
      })
    },
    retrieve: "retrieveRbacRolePolicy",
    input: "selector",
    updates: [{ policy_id: "rpol_other" }],
  },
  {
    name: "fulfillments",
    step: coreFlows.updateFulfillmentStep,
    module: Modules.FULFILLMENT,
    seed: (s, metadata) =>
      s.createFulfillment({
        location_id: "loc",
        provider_id: "manual_test-provider",
        packed_at: new Date("2026-01-01"),
        data: { k: "v" },
        delivery_address: address,
        items: [{ title: "Item", sku: "sku", quantity: 1, barcode: "123" }],
        labels: [],
        order: {},
        metadata,
      }),
    retrieve: "retrieveFulfillment",
    config: { relations: ["items", "labels", "delivery_address"] },
    input: (id, update) => ({ id, ...update }),
    updates: [
      { location_id: "other" },
      { packed_at: new Date("2026-02-02") },
      { delivered_at: new Date("2026-02-02") },
      { data: { k: "changed" } },
    ],
  },
  {
    name: "fulfillment-labels",
    step: coreFlows.updateFulfillmentStep,
    module: Modules.FULFILLMENT,
    seed: async (s) => {
      const { id } = await s.createFulfillment({
        location_id: "loc",
        provider_id: "manual_test-provider",
        delivery_address: address,
        items: [{ title: "Item", sku: "sku", quantity: 1, barcode: "123" }],
        order: {},
      })
      return await s.updateFulfillment(id, {
        labels: [label("1"), label("2")],
      })
    },
    retrieve: "retrieveFulfillment",
    config: { relations: ["labels"] },
    input: (id, update) => ({ id, ...update }),
    updates: [
      { labels: [{ id: "fulla_1" }, { id: "fulla_2" }, label("3")] },
      { labels: [{ id: "fulla_1" }] },
      { labels: [{ id: "fulla_1", tracking_number: "x" }, { id: "fulla_2" }] },
      { labels: [label("3")] },
      { labels: [] },
    ],
    hasMetadata: false,
  },
  {
    name: "fulfillment-without-labels",
    step: coreFlows.updateFulfillmentStep,
    module: Modules.FULFILLMENT,
    seed: (s) =>
      s.createFulfillment({
        location_id: "loc",
        provider_id: "manual_test-provider",
        delivery_address: address,
        items: [{ title: "Item", sku: "sku", quantity: 1, barcode: "123" }],
        order: {},
      }),
    retrieve: "retrieveFulfillment",
    config: { relations: ["labels"] },
    input: (id, update) => ({ id, ...update }),
    updates: [{ labels: [label("1")] }],
    hasMetadata: false,
  },
  {
    name: "return-items",
    step: coreFlows.updateReturnItemsStep,
    module: Modules.ORDER,
    seed: async (s, metadata) => {
      const order = await s.createOrders({
        currency_code: "usd",
        items: [{ title: "Item", quantity: 3, unit_price: 10 }],
      })
      const orderReturn = await s.createReturns({ order_id: order.id })
      await s.createReturnReasons({
        id: "rr_other",
        value: "other",
        label: "Other",
      })
      return await s.createReturnItems({
        return_id: orderReturn.id,
        item_id: order.items[0].id,
        quantity: 1,
        note: "Before",
        metadata,
      })
    },
    retrieve: "retrieveReturnItem",
    input: "array",
    updates: [
      { quantity: 2 },
      { received_quantity: 1 },
      { note: "Other" },
      { reason_id: "rr_other" },
    ],
  },
  {
    name: "gift-cards",
    step: updateGiftCardsStep,
    module: "loyalty",
    seed: (s, metadata) =>
      s.createGiftCards({
        code: "GIFT",
        value: 100,
        currency_code: "usd",
        note: "Before",
        metadata,
      }),
    retrieve: "retrieveGiftCard",
    input: "array",
    updates: [
      { status: "redeemed" },
      { value: 50 },
      { note: "Other" },
      { expires_at: new Date("2030-01-01") },
    ],
  },
]

const buildInput = (input: Case["input"], id: string, update: any) => {
  if (typeof input === "function") {
    return input(id, update)
  }
  return input === "selector"
    ? { selector: { id }, update }
    : [{ id, ...update }]
}

medusaIntegrationTestRunner({
  testSuite: ({ getContainer }) => {
    describe("Step compensation", () => {
      const run = async (workflow: any, input: any) => {
        const { transaction } = await workflow(getContainer()).run({
          input,
          throwOnError: false,
        })

        // Anything other than the failing step is a failed compensation
        const errors = transaction
          .getErrors()
          .map((e: any) => `${e.action}: ${e.error?.message}`)
        expect(errors).toEqual([
          "step-compensation-fail: Failing after the step under test",
        ])
        expect(transaction.getState()).toEqual("reverted")
      }

      const read = async (testCase: Case, id: string) => {
        const service: any = getContainer().resolve(testCase.module)
        const record = await service[testCase.retrieve](id, testCase.config)
        return JSON.parse(
          JSON.stringify(record, (key, value) => {
            if (key === "updated_at") {
              return undefined
            }
            // The countries of a region are returned in no particular order
            if (key === "countries") {
              return value.map((country: any) => country.iso_2).sort()
            }
            if (key === "labels") {
              return [...value].sort((a, b) => a.id.localeCompare(b.id))
            }
            return value
          })
        )
      }

      describe.each(cases)("$name", (testCase) => {
        const workflow = createFailingWorkflow(testCase.name, testCase.step)

        const assertRestored = async (update: any, metadata: any) => {
          const service: any = getContainer().resolve(testCase.module)
          const { id } = await testCase.seed(service, metadata)
          const before = await read(testCase, id)

          await run(workflow, buildInput(testCase.input, id, update))

          expect(await read(testCase, id)).toEqual(before)
        }

        for (const update of testCase.updates) {
          it(`restores the record after updating ${JSON.stringify(update)}`, async () => {
            await assertRestored(update, { k: "v" })
          })
        }

        if (testCase.hasMetadata === false) {
          return
        }

        it("restores changed, added and removed metadata keys", async () => {
          await assertRestored(
            { metadata: { k: "changed", added: "x", removed: "" } },
            { k: "v", removed: "back", nested: { a: 1 } }
          )
        })

        it("restores metadata that was not set", async () => {
          await assertRestored({ metadata: { added: "x" } }, undefined)
        })
      })

      it("restores deleted customer addresses", async () => {
        const service = getContainer().resolve(Modules.CUSTOMER)
        const customer = await service.createCustomers({ email: "a@test.com" })
        const { id } = await service.createCustomerAddresses({
          ...address,
          customer_id: customer.id,
          metadata: { k: "v" },
        })
        const before = await service.retrieveCustomerAddress(id)

        await run(
          createFailingWorkflow(
            "delete-addresses",
            coreFlows.deleteCustomerAddressesStep
          ),
          [id]
        )

        const { updated_at: _, created_at: __, ...expected } = before as any
        expect(await service.retrieveCustomerAddress(id)).toEqual(
          expect.objectContaining(expected)
        )
      })

      it("allows an auth identity to be linked again after a rollback", async () => {
        const service = getContainer().resolve(Modules.AUTH)
        const { id } = await service.createAuthIdentities({
          provider_identities: [{ provider: "emailpass", entity_id: "a@b.c" }],
        })
        const input = { authIdentityId: id, actorType: "customer" }

        await run(
          createFailingWorkflow(
            "auth-app-metadata",
            coreFlows.setAuthAppMetadataStep
          ),
          { ...input, value: "cus_1" }
        )

        const rolledBack = await service.retrieveAuthIdentity(id)
        expect(rolledBack.app_metadata?.customer_id ?? null).toBeNull()

        await coreFlows.setAuthAppMetadataWorkflow(getContainer()).run({
          input: { ...input, value: "cus_2" },
        })
        const relinked = await service.retrieveAuthIdentity(id)
        expect(relinked.app_metadata?.customer_id).toEqual("cus_2")
      })

      it("restores removed target rules as target rules", async () => {
        const service = getContainer().resolve(Modules.PROMOTION)
        const rule = (value: string) => ({
          attribute: "items.product.id",
          operator: "in" as const,
          values: [value],
        })
        const [promotion] = await service.createPromotions([
          {
            code: "BUYGET",
            type: "buyget",
            application_method: {
              type: "percentage",
              target_type: "items",
              allocation: "each",
              value: 100,
              max_quantity: 1,
              apply_to_quantity: 1,
              buy_rules_min_quantity: 1,
              target_rules: [rule("target")],
              buy_rules: [rule("buy")],
            },
          },
        ])

        const readRules = async () => {
          const { application_method: method } =
            await service.retrievePromotion(promotion.id, {
              relations: [
                "application_method.target_rules.values",
                "application_method.buy_rules.values",
              ],
            })
          const values = (rules: any) =>
            rules.flatMap((r: any) => r.values.map((v: any) => v.value))
          return {
            target: values(method!.target_rules),
            buy: values(method!.buy_rules),
            targetIds: method!.target_rules!.map((r) => r.id),
          }
        }
        const { targetIds } = await readRules()

        await run(
          createFailingWorkflow(
            "remove-target-rules",
            coreFlows.removeRulesFromPromotionsStep
          ),
          {
            rule_type: "target_rules",
            data: { id: promotion.id, rule_ids: targetIds },
          }
        )

        const { target, buy } = await readRules()
        expect({ target, buy }).toEqual({ target: ["target"], buy: ["buy"] })
      })
    })
  },
})
