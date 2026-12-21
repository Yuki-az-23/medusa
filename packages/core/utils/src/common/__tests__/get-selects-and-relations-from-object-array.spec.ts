import { getSelectsAndRelationsFromObjectArray } from "../get-selects-and-relations-from-object-array"

describe("getSelectsAndRelationsFromObjectArray", function () {
  it("should return true or false for different types of data", function () {
    const expectations = [
      {
        input: [
          {
            attr_string: "string",
            attr_boolean: true,
            attr_null: null,
            attr_undefined: undefined,
            attr_object: {
              attr_string: "string",
              attr_boolean: true,
              attr_null: null,
              attr_undefined: undefined,
            },
            metadata: {
              is_test: true,
              nested_object: {
                deeply_nested: true,
              },
            },
            attr_array: [
              {
                attr_object: {
                  attr_string: "string",
                  attr_boolean: true,
                  attr_null: null,
                  attr_undefined: undefined,
                },
              },
              {
                attr_object: {
                  attr_string: "string",
                },
              },
            ],
          },
        ],
        output: {
          selects: expect.arrayContaining([
            "attr_string",
            "attr_boolean",
            "attr_null",
            "attr_undefined",
            "attr_object.attr_string",
            "attr_object.attr_boolean",
            "attr_object.attr_null",
            "attr_object.attr_undefined",
            "metadata",
            "attr_array.attr_object.attr_string",
            "attr_array.attr_object.attr_boolean",
            "attr_array.attr_object.attr_null",
            "attr_array.attr_object.attr_undefined",
            "required_attr",
          ]),
          relations: ["attr_object", "attr_array", "attr_array.attr_object"],
        },
      },
    ]

    expectations.forEach((expectation) => {
      expect(
        getSelectsAndRelationsFromObjectArray(expectation.input, {
          requiredFields: ["required_attr"],
        })
      ).toEqual(expectation.output)
    })
  })

  it("should select metadata as a whole, also in relations", function () {
    expect(
      getSelectsAndRelationsFromObjectArray([
        { metadata: { a: 1 }, address: { metadata: { b: 1 } } },
        { metadata: {} },
      ])
    ).toEqual({
      selects: ["metadata", "address.metadata"],
      relations: ["address"],
    })
  })

  it("should treat raw big number values as fields and not relations", function () {
    expect(
      getSelectsAndRelationsFromObjectArray([
        { amount: { value: "10", precision: 20 }, type: { value: "shirt" } },
      ])
    ).toEqual({ selects: ["amount", "type.value"], relations: ["type"] })
  })
})
