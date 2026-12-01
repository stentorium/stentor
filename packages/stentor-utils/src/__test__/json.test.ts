/*! Copyright (c) 2019, XAPPmedia */
import { expect } from "chai";
import { getJSONPath, pruneEmpty } from "../json";

class ArrayExtension extends Array<string> {
    public name: string;

    public constructor() {
        super();

        Object.setPrototypeOf(this, ArrayExtension.prototype);

        this.name = "FOO";
    }
}

describe("#pruneEmpty()", () => {
    describe("when passed undefined", () => {
        it("returns undefined", () => {
            expect(pruneEmpty(undefined)).to.equal(undefined);
        });
    });
    describe("when passed an object with 0", () => {
        it("keeps the 0", () => {
            expect(pruneEmpty({ foo: 0 })).to.deep.equal({ foo: 0 });
        });
    });
    describe("when passed an empty array", () => {
        it("keeps empty arrays", () => {
            expect(pruneEmpty({ foo: [] })).to.deep.equal({ foo: [] });
        });
    });
    describe("when passed an empty object", () => {
        it("keeps empty object", () => {
            expect(pruneEmpty({ foo: {} })).to.deep.equal({ foo: {} });
        });
    });
    describe("when passed an empty string", () => {
        it("prunes the string", () => {
            expect(pruneEmpty({ foo: "" })).to.deep.equal({});
        });
    });
    describe("when passed undefined", () => {
        it("prunes the undefined", () => {
            expect(pruneEmpty({ foo: undefined })).to.deep.equal({});
        });
    });
    describe("when passed nested undefined", () => {
        it("prunes the nested undefined", () => {
            expect(
                pruneEmpty({
                    foo: {
                        key: undefined
                    }
                })
            ).to.deep.equal({
                foo: {}
            });
        });
    });
    xdescribe("when passed a class that extends an array", () => {
        // NOTE: This test fails,
        // leaving it to document a known issue.
        it("removes the empty strings", () => {
            const arg = new ArrayExtension();
            arg.push(undefined, "bar");
            expect(arg).to.exist;
            const clone = pruneEmpty(arg);
            expect(clone).to.exist;
            expect(clone[0]).to.equal("bar");
        });
    });
});

describe("#getJSONPath()", () => {
    const json = {
        session: { name: "Ada", tags: ["a", "b", "c"], nested: { deep: { value: 0 } } },
        items: [{ id: 1, kind: "x" }, { id: 2, kind: "y" }, { id: 3, kind: "x" }],
        "a,b": "comma"
    };
    it("returns an array with the value at a dotted path", () => {
        expect(getJSONPath("$.session.name", json)).to.deep.equal(["Ada"]);
    });
    it("returns falsy leaf values", () => {
        expect(getJSONPath("$.session.nested.deep.value", json)).to.deep.equal([0]);
    });
    it("returns an empty array when nothing matches", () => {
        expect(getJSONPath("$.session.missing", json)).to.deep.equal([]);
    });
    it("supports wildcards and filters", () => {
        expect(getJSONPath("$.items[*].id", json)).to.deep.equal([1, 2, 3]);
        expect(getJSONPath("$.items[?(@.kind === 'x')].id", json)).to.deep.equal([1, 3]);
    });
    it("supports array slices", () => {
        expect(getJSONPath("$.session.tags[0:2]", json)).to.deep.equal(["a", "b"]);
        expect(getJSONPath("$.session.tags[-1:]", json)).to.deep.equal(["c"]);
    });
    it("returns undefined for undefined json", () => {
        expect(getJSONPath("$.foo", undefined)).to.be.undefined;
    });
});
