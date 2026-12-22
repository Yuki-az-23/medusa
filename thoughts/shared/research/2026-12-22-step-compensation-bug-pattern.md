# The most common bug pattern in Medusa's issues: rollbacks that don't restore the previous state

Based on all 4,222 issues of medusajs/medusa (83 open) and the `develop` branch at `2e4ce80391`, on 2026-12-22.

## The pattern

A workflow step has two halves: the action, and a _compensation_ that undoes it when a later step fails. In many update steps the two halves disagree about what was saved:

```ts
// Action: saves only the fields that this update sends
const prev = await service.listCustomers(selector, { select: ["company_name"] })

// Compensation: writes back a fixed list, whether it was saved or not
await service.updateCustomers(id, {
  first_name: prev.first_name, // undefined -> stored as null
  email: prev.email, // undefined -> stored as null
})
```

Nothing fails visibly. The API returns the error of the step that failed, and the record is damaged.

## How it was found

Issue titles were matched against ten candidate patterns (documentation issues excluded).

| Group (title match)         | Open issues   | Is it one bug pattern?                 |
| --------------------------- | ------------- | -------------------------------------- |
| Payments and webhooks       | 13 (15.7%)    | No, an area with many unrelated causes |
| Admin UI                    | 10 (12.0%)    | No, an area                            |
| **Compensation / rollback** | **9 (10.8%)** | **Yes, one mechanism**                 |
| Inventory and reservations  | 8 (9.6%)      | No, an area                            |
| Promotions                  | 5 (6.0%)      | No, an area                            |
| Concurrency and locking     | 4 (4.8%)      | Yes                                    |

Rollback issues are not the largest _topic_. They are the largest group that shares one _mechanism_. They are also recent: 15 of the 23 rollback titles since October 2024 are from the last six months. Keyword matching is approximate, so treat the percentages as indicative.

## Root causes

| #   | Cause                                                                                                                | Effect                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | The compensation writes a fixed list of fields that were not all saved                                               | Unrelated fields become `null`, or the rollback crashes on a required field and the change stays |
| 2   | `getSelectsAndRelationsFromObjectArray` turned `metadata: { k }` into the select `metadata.k`, which returns nothing | Metadata changes are never rolled back                                                           |
| 3   | Modules _merge_ metadata, so writing the old value back can't remove a key                                           | Keys added by the failed update stay                                                             |
| 4   | The snapshot includes joined records (`customer`, `order`) that are then written back                                | The rollback crashes                                                                             |
| 5   | The compensation calls the wrong method                                                                              | Removed promotion _target_ rules come back as _buy_ rules                                        |

Cause 2 sits in one shared helper that 51 step files use, which is why the problem is so widespread.

## What was fixed

- `getSelectsAndRelationsFromObjectArray` selects `metadata` as a whole, and treats raw big numbers as values rather than relations.
- New `buildUpdateRestoreData` restores only the fields the update set. New `withRestorableMetadata` clears added metadata keys. Both generalize what was already done for products in medusajs/medusa#17722.
- The affected steps in `core-flows`, and the gift card step in the loyalty plugin, use them.
- `step-compensation.spec.ts` runs each step, fails the workflow, and requires the record to be unchanged. New update steps should be added to it.

Stores, product categories, product options, and `upsertTaxRates` _replace_ metadata instead of merging it. Their steps restore it as is.

### Issues

| Issue                                                                                                                  | Status here                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [17500](https://github.com/medusajs/medusa/issues/17500) update steps null out fields, crash, or never revert metadata | Fixed, for the 7 reported steps and the others with the same problem                                    |
| [17299](https://github.com/medusajs/medusa/issues/17299) deleted customer addresses are not restored                   | Fixed                                                                                                   |
| [18211](https://github.com/medusajs/medusa/issues/18211) `app_metadata` keeps the actor key                            | Fixed, with the approach approved in upstream PR [18221](https://github.com/medusajs/medusa/pull/18221) |
| Claim, exchange, and return updates crash on rollback                                                                  | Fixed, no matching issue title found                                                                    |
| Rolling back a fulfillment update crashes if it removed a label, and never restores `data`                             | Fixed, no matching issue title found                                                                    |
| Removed target rules are restored as buy rules                                                                         | Fixed, no matching issue title found                                                                    |

## Not fixed: rollback issues with a different cause

These need their own change. Several affect how payments are handled or how every workflow runs.

| Issue                                                    | Cause                                                                  |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| [18259](https://github.com/medusajs/medusa/issues/18259) | The engine reverses the order of compensations around a skipped `when` |
| [17161](https://github.com/medusajs/medusa/issues/17161) | An error while saving a checkpoint escapes the engine                  |
| [17486](https://github.com/medusajs/medusa/issues/17486) | Canceling a stored workflow depends on the key order of a JSON column  |
| [17948](https://github.com/medusajs/medusa/issues/17948) | A payment session is recreated with the data of the refunded one       |
| [17878](https://github.com/medusajs/medusa/issues/17878) | Unassigning a product option doesn't save the variants' values         |
| [18435](https://github.com/medusajs/medusa/issues/18435) | A guest customer that another cart uses is deleted                     |

## Known limits

- Other JSON columns that are merged on update, such as an order change action's `details` or a fulfillment's `data`, still keep added keys. They have no way to delete a key ([17502](https://github.com/medusajs/medusa/issues/17502)).
- After an `app_metadata` rollback the key is `null` rather than absent, for the same reason.
