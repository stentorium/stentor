/*! Copyright (c) 2021, XAPPmedia */
import { expect } from "chai";
import * as fs from "fs";
import * as http from "node:http";
import { AddressInfo } from "node:net";
import * as path from "path";

import { fetchUrl, linkify, isUrl } from "../net";

describe(`#${linkify.name}()`, () => {
    it("returns the correct result", () => {
        expect(linkify(undefined)).to.equal(undefined);
        expect(linkify("")).to.equal("");
        expect(linkify("foo")).to.equal("foo");
        expect(linkify("www.google.com is a search engine that is comparable to https://askjeeves.com ")).to.equal("[www.google.com](https://www.google.com) is a search engine that is comparable to [https://askjeeves.com](https://askjeeves.com) ");
        expect(linkify("www.google.com is a search engine that is comparable to https://askjeeves.com ", "html")).to.equal("<a target=\"_blank\" href=\"https://www.google.com\">www.google.com</a> is a search engine that is comparable to <a target=\"_blank\" href=\"https://askjeeves.com\">https://askjeeves.com</a> ");
    });
    describe("with existing URLs", () => {
        it("returns the correct result", () => {
            expect(linkify("[Google](https://google.com] is a search engine that is comparable to https://askjeeves.com ")).to.equal("[Google](https://google.com] is a search engine that is comparable to [https://askjeeves.com](https://askjeeves.com) ");
            expect(linkify("Ok, <a href=\"https://google.com\" >Google</a> is a search engine that is comparable to https://askjeeves.com ")).to.equal("Ok, <a href=\"https://google.com\" >Google</a> is a search engine that is comparable to [https://askjeeves.com](https://askjeeves.com) ");
        });
    })
});

describe(`#${isUrl}()`, () => {
    it("returns the correct result", () => {
        expect(isUrl("https://xapp.ai")).to.be.true;
        expect(isUrl("tel:999-999-9999")).to.be.true;
        expect(isUrl(undefined)).to.be.false;
        expect(isUrl("hi how are you")).to.be.false;
    });
})

describe(`#${fetchUrl.name}()`, () => {
    let server: http.Server;
    let base: string;

    before((done) => {
        server = http.createServer((req, res) => {
            if (req.url === "/ok") {
                res.writeHead(200);
                res.write("hello ");
                res.end("world");
            } else {
                res.writeHead(404);
                res.end("missing");
            }
        });
        server.listen(0, "127.0.0.1", () => {
            base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
            done();
        });
    });

    after((done) => {
        server.close(() => done());
    });

    it("returns the body of a successful http request", async () => {
        expect(await fetchUrl(`${base}/ok`)).to.equal("hello world");
    });
    it("rejects on a status code outside 2xx", async () => {
        let error: Error;
        try {
            await fetchUrl(`${base}/missing`);
        } catch (e) {
            error = e;
        }
        expect(error.message).to.equal(`Failed to load file from url: ${base}/missing, status code: 404`);
    });
    it("reads a file url, resolving the path after file:/// against the working directory", async () => {
        const dir = fs.mkdtempSync("stentor-net-");
        try {
            const file = path.join(dir, "test.txt");
            fs.writeFileSync(file, "from disk");
            expect(await fetchUrl(`file:///${file}`)).to.equal("from disk");
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
    it("throws on an unsupported protocol", () => {
        expect(() => fetchUrl("ftp://example.com")).to.throw("Protocol not supported: ftp://example.com");
    });
});
