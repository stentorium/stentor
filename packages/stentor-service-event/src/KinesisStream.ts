/*! Copyright (c) 2019, XAPPmedia */
/* eslint-disable no-console */
import { Event } from "stentor-models";
import { randomString } from "stentor-utils";
import { AbstractEventStream } from "./AbstractEventStream";

// AWS SDK v3 only
import {
    KinesisClient,
    PutRecordsCommand,
    PutRecordsCommandOutput,
    PutRecordsRequestEntry
} from "@aws-sdk/client-kinesis";

const globalKinesis = new KinesisClient({});

/** How many times a record is offered to Kinesis before the flush fails: the first send and two retries. */
export const PUT_RECORDS_MAX_ATTEMPTS = 3;
/** Pause before the first retry of refused records. It doubles for each retry after that. */
export const PUT_RECORDS_RETRY_DELAY_MS = 100;

/**
 * A PutRecords that Kinesis accepted only in part. `notDelivered` is how many of the batch's
 * `total` records are not in the stream; the rest are.
 */
export class PartialPutRecordsError extends Error {
    public readonly name = "PartialPutRecordsError";

    public constructor(
        public readonly notDelivered: number,
        public readonly total: number,
        public readonly reasons: string[]
    ) {
        super(`Kinesis refused ${notDelivered} of ${total} record(s): ${reasons.join(", ") || "no error code"}`);
        // Keeps instanceof working when the package is compiled to ES5
        Object.setPrototypeOf(this, PartialPutRecordsError.prototype);
    }
}

interface Refused {
    count: number;
    /** The refused records, when the answer says which they are. */
    records?: PutRecordsRequestEntry[];
    codes: string[];
}

function refusedBy(output: PutRecordsCommandOutput | undefined, sent: PutRecordsRequestEntry[]): Refused | undefined {
    if (!output || !output.FailedRecordCount) {
        return undefined;
    }
    // The answer has one entry per record, in the order they were sent.
    const results = output.Records || [];
    const records = sent.filter((_, index) => !!results[index] && !!results[index].ErrorCode);
    const codes = results
        .map(result => result && result.ErrorCode)
        .filter((code, index, all) => !!code && all.indexOf(code) === index);
    if (records.length === 0) {
        return { count: output.FailedRecordCount, codes };
    }
    return { count: records.length, records, codes };
}

export type PartitionKeyGenerator = () => string;

export function staticPartitionGenerator(partition: string): PartitionKeyGenerator {
    return (): string => partition;
}

export function randomPartitionKeyGenerator(stringSize = 5): PartitionKeyGenerator {
    return (): string => randomString(stringSize);
}

function generateRecords(
    events: Event<any>[] = [],
    partitionGenerator: PartitionKeyGenerator = randomPartitionKeyGenerator()
): PutRecordsRequestEntry[] {
    // Data stays a string, as it always was here: the SDK encodes it as UTF-8 on the way out
    return events.map(event => ({
        Data: JSON.stringify(event),
        PartitionKey: partitionGenerator()
    })) as unknown[] as PutRecordsRequestEntry[];
}

export interface KinesisStreamProps {
    streamName: string;
    partitionKey?: string | PartitionKeyGenerator;
    kinesis?: KinesisClient;
}

export class KinesisStream extends AbstractEventStream {
    private readonly streamName: string;
    private readonly kinesis: KinesisClient;
    private readonly partitionGenerator: PartitionKeyGenerator;

    public constructor(props: KinesisStreamProps) {
        super();
        if (!props.streamName) {
            throw new Error("Stream name must be provided for Kinesis event streaming.");
        }
        this.streamName = props.streamName;
        this.kinesis = props.kinesis || globalKinesis;
        if (props.partitionKey) {
            if (typeof props.partitionKey === "string") {
                this.partitionGenerator = staticPartitionGenerator(props.partitionKey);
            } else {
                this.partitionGenerator = props.partitionKey;
            }
        }
    }

    public async flushEvents(events: Event<any>[]): Promise<void> {
        console.time("Kinesis Flush");
        const StreamName = this.streamName;

        try {
            const records = generateRecords(events, this.partitionGenerator);

            await this.putRecords(StreamName, records);

            console.timeEnd("Kinesis Flush");
        } catch (e) {
            console.error("Error generating kinesis records.", e);
            throw e;
        }
    }

    /**
     * PutRecords is not all-or-nothing: a throttled shard or an internal failure answers 200 with
     * FailedRecordCount above 0 and an ErrorCode on each record it did not take. Those records are
     * sent again, on their own, up to PUT_RECORDS_MAX_ATTEMPTS sends in all. Any still refused
     * then reject with a {@link PartialPutRecordsError}.
     */
    private async putRecords(StreamName: string, records: PutRecordsRequestEntry[]): Promise<void> {
        const total = records.length;
        let toSend = records;

        for (let attempt = 1; ; attempt++) {
            let output: PutRecordsCommandOutput;
            try {
                output = await this.kinesis.send(new PutRecordsCommand({ StreamName, Records: toSend }));
            } catch (e) {
                if (attempt === 1) {
                    throw e;
                }
                // Part of the batch is already in the stream, so say how much of it is not
                throw new PartialPutRecordsError(toSend.length, total, [e instanceof Error ? e.message : String(e)]);
            }

            const refused = refusedBy(output, toSend);
            if (!refused) {
                return;
            }
            if (!refused.records || attempt >= PUT_RECORDS_MAX_ATTEMPTS) {
                throw new PartialPutRecordsError(refused.count, total, refused.codes);
            }

            console.warn(
                `Kinesis refused ${refused.count} of ${toSend.length} record(s) (${refused.codes.join(", ")}), sending them again`
            );
            toSend = refused.records;
            await new Promise(resolve => setTimeout(resolve, PUT_RECORDS_RETRY_DELAY_MS * Math.pow(2, attempt - 1)));
        }
    }
}
