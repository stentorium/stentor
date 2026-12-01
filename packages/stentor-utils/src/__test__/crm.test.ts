/*! Copyright (c) 2026, XAPP AI */
import { expect } from "chai";
import * as sinon from "sinon";

import { getNextDays, incompleteLeadPrefix, isValidISOString, isValidString, isValidUrl } from "../crm";

describe(`#${isValidString.name}()`, () => {
    it("accepts a string with content", () => {
        expect(isValidString("a")).to.be.true;
        expect(isValidString("  a  ")).to.be.true;
    });
    it("rejects empty and whitespace-only strings", () => {
        expect(isValidString("")).to.be.false;
        expect(isValidString("   ")).to.be.false;
        expect(isValidString("\n\t")).to.be.false;
    });
    it("rejects non-strings", () => {
        expect(isValidString(undefined)).to.be.false;
        expect(isValidString(null)).to.be.false;
        expect(isValidString(0)).to.be.false;
        expect(isValidString(1)).to.be.false;
        expect(isValidString({})).to.be.false;
        expect(isValidString(["a"])).to.be.false;
    });
});

describe(`#${isValidISOString.name}()`, () => {
    it("accepts an ISO date and time", () => {
        expect(isValidISOString("2026-08-15T14:03:00.000Z")).to.be.true;
        expect(isValidISOString("2026-08-15T14:03:00-04:00")).to.be.true;
        expect(isValidISOString("2026-08-15T14:03")).to.be.true;
    });
    it("rejects a date without a time", () => {
        expect(isValidISOString("2026-08-15")).to.be.false;
    });
    it("rejects an unparseable value that contains a T", () => {
        expect(isValidISOString("Tuesday")).to.be.false;
        expect(isValidISOString("2026-13-45T99:99:99Z")).to.be.false;
    });
    it("rejects blanks and non-strings", () => {
        expect(isValidISOString("")).to.be.false;
        expect(isValidISOString("   ")).to.be.false;
        expect(isValidISOString(undefined)).to.be.false;
        expect(isValidISOString(1723730580000)).to.be.false;
        expect(isValidISOString(new Date())).to.be.false;
    });
});

describe(`#${isValidUrl.name}()`, () => {
    it("accepts http and https URLs", () => {
        expect(isValidUrl("https://example.com/contact")).to.be.true;
        expect(isValidUrl("http://example.com")).to.be.true;
        expect(isValidUrl("HTTPS://EXAMPLE.COM")).to.be.true;
    });
    it("accepts a URL with surrounding whitespace, as new URL does", () => {
        expect(isValidUrl("  https://example.com  ")).to.be.true;
    });
    it("rejects other protocols", () => {
        expect(isValidUrl("javascript:alert(1)")).to.be.false;
        expect(isValidUrl("data:text/html,<script>alert(1)</script>")).to.be.false;
        expect(isValidUrl("ftp://example.com")).to.be.false;
        expect(isValidUrl("file:///etc/passwd")).to.be.false;
        expect(isValidUrl("tel:5551234567")).to.be.false;
    });
    it("rejects free text, blanks and non-strings", () => {
        expect(isValidUrl("example.com")).to.be.false;
        expect(isValidUrl("not a url")).to.be.false;
        expect(isValidUrl("")).to.be.false;
        expect(isValidUrl("   ")).to.be.false;
        expect(isValidUrl(undefined)).to.be.false;
        expect(isValidUrl({ href: "https://example.com" })).to.be.false;
    });
});

describe(`#${incompleteLeadPrefix.name}()`, () => {
    it("labels a lead with a transcript as a chat capture", () => {
        expect(incompleteLeadPrefix(true)).to.equal("[Partial Chat Capture]");
    });
    it("labels a lead without a transcript as a form fill", () => {
        expect(incompleteLeadPrefix(false)).to.equal("[Partial Form Fill]");
    });
});

describe(`#${getNextDays.name}()`, () => {
    let clock: sinon.SinonFakeTimers;

    afterEach(() => {
        clock?.restore();
    });

    function at(iso: string): void {
        clock = sinon.useFakeTimers({ now: new Date(iso), toFake: ["Date"] });
    }

    it("returns the next n days after today in New York by default", () => {
        at("2026-08-15T16:00:00Z");
        expect(getNextDays(3)).to.deep.equal([{ date: "2026-08-16" }, { date: "2026-08-17" }, { date: "2026-08-18" }]);
    });
    it("returns an empty list for n = 0", () => {
        at("2026-08-15T16:00:00Z");
        expect(getNextDays(0)).to.deep.equal([]);
    });
    it("crosses a month end", () => {
        at("2026-04-29T16:00:00Z");
        expect(getNextDays(2)).to.deep.equal([{ date: "2026-04-30" }, { date: "2026-05-01" }]);
    });
    it("crosses a year end", () => {
        at("2026-12-30T16:00:00Z");
        expect(getNextDays(3)).to.deep.equal([{ date: "2026-12-31" }, { date: "2027-01-01" }, { date: "2027-01-02" }]);
    });
    it("crosses a leap day", () => {
        at("2028-02-28T16:00:00Z");
        expect(getNextDays(2)).to.deep.equal([{ date: "2028-02-29" }, { date: "2028-03-01" }]);
    });
    it("counts from New York's date, not UTC's, late in the evening", () => {
        // 01:00 UTC on Aug 16 is 21:00 on Aug 15 in New York (EDT, UTC-4).
        at("2026-08-16T01:00:00Z");
        expect(getNextDays(1)).to.deep.equal([{ date: "2026-08-16" }]);
    });
    it("uses standard time in winter, not a fixed UTC-4 offset", () => {
        // 04:30 UTC on Dec 1 is 23:30 on Nov 30 in New York (EST, UTC-5). A fixed UTC-4
        // offset reads it as 00:30 on Dec 1 and starts a day late.
        at("2026-12-01T04:30:00Z");
        expect(getNextDays(1)).to.deep.equal([{ date: "2026-12-01" }]);
    });
    it("uses the timezone it is given", () => {
        // 05:00 UTC on Aug 16 is 22:00 on Aug 15 in Los Angeles and 01:00 on Aug 16 in New York.
        at("2026-08-16T05:00:00Z");
        expect(getNextDays(1, "America/Los_Angeles")).to.deep.equal([{ date: "2026-08-16" }]);
        expect(getNextDays(1, "America/New_York")).to.deep.equal([{ date: "2026-08-17" }]);
    });
    it("is not shifted by a DST change inside the range", () => {
        // Clocks go back in New York on Nov 1 2026.
        at("2026-10-31T12:00:00Z");
        expect(getNextDays(3)).to.deep.equal([{ date: "2026-11-01" }, { date: "2026-11-02" }, { date: "2026-11-03" }]);
    });
    it("throws on an unknown timezone", () => {
        at("2026-08-15T16:00:00Z");
        expect(() => getNextDays(1, "Not/AZone")).to.throw(RangeError);
    });
});
