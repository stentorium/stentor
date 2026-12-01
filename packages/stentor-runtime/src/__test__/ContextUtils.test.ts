/*! Copyright (c) 2026, XAPP AI */
import { expect } from "chai";

import { APIGatewayEvent, bstContext, LambdaContext, lambdaAPIGatewayContext, virtualBstContext } from "../ContextUtils";

const PATH = "/dev/apps/my-app-id/run/alexa";

describe("ContextUtils", () => {
    describe("#bstContext()", () => {
        it("returns undefined when the context already has a stentor context", () => {
            expect(bstContext({}, { stentorContext: {}, request: { url: PATH, method: "POST" } })).to.be.undefined;
        });
        it("returns undefined when the context has no request", () => {
            expect(bstContext({}, {})).to.be.undefined;
        });
        it("parses the appId and platform from the path and passes a POST body through", () => {
            const body = { foo: "bar" };
            const { event, context } = bstContext(body, { request: { url: PATH, method: "POST" } });
            expect(event).to.equal(body);
            expect(context.appId).to.equal("my-app-id");
            expect(context.platform).to.equal("alexa");
            expect(context.rawBody).to.equal(JSON.stringify(body));
            expect(context.buildResponse(200, { result: true })).to.deep.equal({ result: true });
            const remaining = context.getRemainingTimeInMillis();
            expect(remaining).to.be.greaterThan(0);
            expect(remaining).to.be.at.most(6000);
        });
        it("uses the query string as the event on a GET", () => {
            const { event } = bstContext({}, { request: { url: `${PATH}?a=1&b=two&&c=`, method: "GET" } });
            expect(event).to.deep.equal({ a: "1", b: "two", c: "" });
        });
    });

    describe("#virtualBstContext()", () => {
        it("parses the path from the test context", () => {
            const lambdaEvent = { testContext: { path: PATH } };
            const { event, context } = virtualBstContext(lambdaEvent);
            expect(event).to.equal(lambdaEvent);
            expect(context.appId).to.equal("my-app-id");
            expect(context.platform).to.equal("alexa");
            expect(context.rawBody).to.equal(JSON.stringify(lambdaEvent));
            expect(context.buildResponse(200, "ok")).to.equal("ok");
        });
    });

    describe("#lambdaAPIGatewayContext()", () => {
        const lambdaContext = { getRemainingTimeInMillis: (): number => 1000 } as LambdaContext;

        function gatewayEvent(body: string, contentType: string): APIGatewayEvent {
            return {
                path: PATH,
                body,
                headers: { "Content-Type": contentType }
            } as APIGatewayEvent;
        }

        it("parses a JSON body", () => {
            const { event, context } = lambdaAPIGatewayContext(gatewayEvent(`{"a":1}`, "application/json"), lambdaContext);
            expect(event).to.deep.equal({ a: 1 });
            expect(context.appId).to.equal("my-app-id");
            expect(context.platform).to.equal("alexa");
            expect(context.getRemainingTimeInMillis()).to.equal(1000);
        });
        it("parses a form encoded body", () => {
            const { event } = lambdaAPIGatewayContext(gatewayEvent("From=123&Body=hi", "application/x-www-form-urlencoded"), lambdaContext);
            expect(event).to.deep.equal({ From: "123", Body: "hi" });
        });
        it("builds a JSON response", () => {
            const { context } = lambdaAPIGatewayContext(gatewayEvent("{}", "application/json"), lambdaContext);
            expect(context.buildResponse(200, { a: 1 })).to.deep.equal({
                statusCode: 200,
                headers: { "Access-Control-Allow-Origin": "*" },
                body: `{"a":1}`
            });
        });
        it("builds an XML response", () => {
            const { context } = lambdaAPIGatewayContext(gatewayEvent("{}", "application/json"), lambdaContext);
            expect(context.buildResponse(200, { type: "XML", payload: "<Response/>" })).to.deep.equal({
                statusCode: 200,
                headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "text/xml; charset=utf-8" },
                body: "<Response/>"
            });
        });
    });
});
