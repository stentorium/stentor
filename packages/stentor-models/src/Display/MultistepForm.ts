/*! Copyright (c) 2024, XAPP AI */
import { FormStep } from "../Form";
import { BaseDisplay } from "./Types";

/**
 * This is for the top header. The "step" is the name of the step the click should take to.
 */
export interface FormHeaderItem {
    label: string;
    step: string;
}

/**
 * FORM Display type
 */
export interface MultistepForm extends BaseDisplay {
    type: "FORM";
    name: string;
    header: FormHeaderItem[];
    labelHeader: boolean;
    /**
     * How the form shows the visitor where they are.
     *
     * - "steps": the step count ("Step 2 of 3") and a progress bar. The header labels are not
     *   shown; `header` is still sent for channels that only know the header.
     * - "labels": the header's labels are shown as well, for a form whose labels were written
     *   by the business.
     *
     * When absent the channel decides.
     */
    progress?: "steps" | "labels";
    steps: FormStep[];
}
