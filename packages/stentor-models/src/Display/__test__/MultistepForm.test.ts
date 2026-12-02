/*! Copyright (c) 2026, XAPP AI */
import { expect } from "chai";

import { MultistepForm } from "../MultistepForm";
// Imported through the package entry point rather than the module, so a type dropped from a
// barrel file fails here instead of silently leaving the published surface.
import { MultistepForm as ExportedMultistepForm } from "../../index";

const form: MultistepForm = {
    type: "FORM",
    name: "booking_preferred_time",
    header: [{ step: "service_request", label: "Request" }],
    labelHeader: true,
    steps: [{ name: "service_request", fields: [] }]
};

describe("MultistepForm", () => {
    it("leaves progress to the widget when the form does not say", () => {
        const exported: ExportedMultistepForm = form;

        expect(exported.progress).to.equal(undefined);
    });

    it("can ask for the step count and bar alone", () => {
        const steps: MultistepForm = { ...form, progress: "steps" };

        expect(steps.progress).to.equal("steps");
    });

    it("can ask for its header labels to be kept", () => {
        const labels: MultistepForm = { ...form, progress: "labels" };

        expect(labels.progress).to.equal("labels");
    });

    it("rejects a progress style that does not exist", () => {
        // @ts-expect-error only "steps" and "labels" are progress styles
        const wrong: MultistepForm = { ...form, progress: "dots" };

        expect(wrong.progress).to.equal("dots");
    });
});
