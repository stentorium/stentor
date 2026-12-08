/*! Copyright (c) 2019, XAPPmedia */
import * as Chai from "chai";
import * as Sinon from "sinon";
import SinonChai from "sinon-chai";

import { Event } from "stentor-models";
import {
    KinesisStream,
    KinesisStreamProps,
    PartialPutRecordsError,
    PUT_RECORDS_MAX_ATTEMPTS,
    randomPartitionKeyGenerator,
    staticPartitionGenerator
} from "../KinesisStream";

Chai.use(SinonChai);
const expect = Chai.expect;

describe("KinesisStream", () => {
    let putRecordsStub: Sinon.SinonStub;
    let sendStub: Sinon.SinonStub;
    let testKinesis: any;

    const testEvent: Event<any> = {
        type: "REQUEST",
        name: "Test Event",
        payload: {
            message: "An Event thrown in a firehouse stream test."
        }
    };

    before(() => {
        // Create a mock client that works with both v2 and v3 APIs
        testKinesis = {
            putRecords: Sinon.stub(),
            send: Sinon.stub()
        };
        putRecordsStub = testKinesis.putRecords;
        sendStub = testKinesis.send;

        // Mock the PutRecordsCommand for v3 API
        sendStub.callsFake(() => {
            // The command should have the input property with our parameters
            return Promise.resolve();
        });
    });

    beforeEach(() => {
        putRecordsStub.resetHistory();
        putRecordsStub.resetBehavior();
        sendStub.resetHistory();
        sendStub.resetBehavior();
        
        // Mock v2 API
        putRecordsStub.returns({
            promise: () => Promise.resolve()
        });
        
        // Mock v3 API
        sendStub.returns(Promise.resolve());
    });

    describe("Constructor", () => {
        it("Tests that an error is thrown if the stream name is not provided.", () => {
            let caughtError: Error;
            try {
                new KinesisStream({ streamName: undefined });
            } catch (e) {
                caughtError = e;
            }
            expect(caughtError).to.exist;
            expect(caughtError).to.be.instanceOf(Error);
            expect(caughtError.message).to.equal("Stream name must be provided for Kinesis event streaming.");
        });
    });

    describe("staticPartitionGenerator", () => {
        it("Tests that the string entered is the string returned.", () => {
            const generator = staticPartitionGenerator("Test");
            expect(generator()).to.equal("Test");
        });
    });

    describe("random", () => {
        it("Tests that the string entered is different each time.", () => {
            const generator = randomPartitionKeyGenerator();
            expect(generator()).to.not.equal(generator()); // It's possible that this will fail because it's "random", but that's extremely unlikely.
        });

        it("Tests that the size of the string is taken in to account.", () => {
            const stringSize = 10;
            const generator = randomPartitionKeyGenerator(stringSize);
            expect(generator()).to.have.length(stringSize);
        });
    });

    describe("KinesisStream class", () => {
        it("Tests that the flush sends all the records.", async () => {
            const props: KinesisStreamProps = {
                streamName: "StreamName",
                partitionKey: "TestPartition",
                kinesis: testKinesis
            };
            const stream = new KinesisStream(props);
            stream.addEvent(testEvent);
            await stream.flush();

            // The implementation tries v3 first, then falls back to v2
            // Since v3 SDK is available in devDependencies, it will use the v3 API
            if (sendStub.called) {
                // AWS SDK v3 - check the send method was called with a command
                expect(sendStub).to.have.been.calledOnce;
                const command = sendStub.getCall(0).args[0];
                expect(command.input).to.deep.equal({
                    StreamName: "StreamName",
                    Records: [
                        {
                            Data: JSON.stringify(testEvent),
                            PartitionKey: "TestPartition"
                        }
                    ]
                });
            } else {
                // AWS SDK v2 - check the putRecords method was called
                expect(putRecordsStub).to.have.been.calledWithMatch({
                    StreamName: "StreamName",
                    Records: [
                        {
                            Data: JSON.stringify(testEvent),
                            PartitionKey: "TestPartition"
                        }
                    ]
                });
            }
        });

        it("Tests that the custom generator uses the partition.", async () => {
            const props: KinesisStreamProps = {
                streamName: "StreamName",
                partitionKey: () => "MyOwnPartition",
                kinesis: testKinesis
            };
            const stream = new KinesisStream(props);
            stream.addEvent(testEvent);
            await stream.flush();

            // The implementation tries v3 first, then falls back to v2
            // Since v3 SDK is available in devDependencies, it will use the v3 API
            if (sendStub.called) {
                // AWS SDK v3 - check the send method was called with a command
                expect(sendStub).to.have.been.calledOnce;
                const command = sendStub.getCall(0).args[0];
                expect(command.input).to.deep.equal({
                    StreamName: "StreamName",
                    Records: [
                        {
                            Data: JSON.stringify(testEvent),
                            PartitionKey: "MyOwnPartition"
                        }
                    ]
                });
            } else {
                // AWS SDK v2 - check the putRecords method was called
                expect(putRecordsStub).to.have.been.calledWithMatch({
                    StreamName: "StreamName",
                    Records: [
                        {
                            Data: JSON.stringify(testEvent),
                            PartitionKey: "MyOwnPartition"
                        }
                    ]
                });
            }
        });

        it("Tests that an error is thrown if the records can not be stringified.", async () => {
            const circular: any = { param1: "param" };
            circular.o = circular;
            const circularEvent = {
                ...testEvent,
                payload: circular
            };
            const props: KinesisStreamProps = {
                streamName: "StreamName",
                partitionKey: "TestPartition",
                kinesis: testKinesis
            };
            const stream = new KinesisStream(props);
            stream.addEvent(circularEvent);

            let caughtError: Error;
            try {
                await stream.flush();
            } catch (e) {
                caughtError = e;
            }
            expect(caughtError).to.exist;
        });
    });

    describe("PutRecords partial failures", () => {
        const events: Event<any>[] = ["one", "two", "three"].map(name => ({
            type: "REQUEST",
            name,
            payload: {}
        }));
        const record = (event: Event<any>): object => ({
            Data: JSON.stringify(event),
            PartitionKey: "TestPartition"
        });
        const accepted = { SequenceNumber: "1", ShardId: "shardId-000000000000" };
        const refused = {
            ErrorCode: "ProvisionedThroughputExceededException",
            ErrorMessage: "Rate exceeded for shard shardId-000000000000"
        };

        function streamWithEvents(): KinesisStream {
            const stream = new KinesisStream({
                streamName: "StreamName",
                partitionKey: "TestPartition",
                kinesis: testKinesis
            });
            events.forEach(event => stream.addEvent(event));
            return stream;
        }

        it("Tests that a fully accepted batch is sent once.", async () => {
            sendStub.resolves({ FailedRecordCount: 0, Records: [accepted, accepted, accepted] });

            await streamWithEvents().flush();

            expect(sendStub).to.have.been.calledOnce;
        });

        it("Tests that only the refused record is sent again.", async () => {
            sendStub.onCall(0).resolves({ FailedRecordCount: 1, Records: [accepted, refused, accepted] });
            sendStub.onCall(1).resolves({ FailedRecordCount: 0, Records: [accepted] });

            await streamWithEvents().flush();

            expect(sendStub).to.have.been.calledTwice;
            expect(sendStub.getCall(0).args[0].input.Records).to.deep.equal(events.map(record));
            expect(sendStub.getCall(1).args[0].input).to.deep.equal({
                StreamName: "StreamName",
                Records: [record(events[1])]
            });
        });

        it("Tests that each retry sends only what the attempt before it had refused.", async () => {
            sendStub.onCall(0).resolves({ FailedRecordCount: 2, Records: [refused, accepted, refused] });
            sendStub.onCall(1).resolves({ FailedRecordCount: 1, Records: [accepted, refused] });
            sendStub.onCall(2).resolves({ FailedRecordCount: 0, Records: [accepted] });

            await streamWithEvents().flush();

            expect(sendStub).to.have.been.calledThrice;
            expect(sendStub.getCall(1).args[0].input.Records).to.deep.equal([record(events[0]), record(events[2])]);
            expect(sendStub.getCall(2).args[0].input.Records).to.deep.equal([record(events[2])]);
        });

        it("Tests that it stops after the bounded attempts and rejects with the count.", async () => {
            sendStub.onCall(0).resolves({ FailedRecordCount: 1, Records: [accepted, refused, accepted] });
            sendStub.resolves({ FailedRecordCount: 1, Records: [refused] });

            let caughtError: PartialPutRecordsError;
            try {
                await streamWithEvents().flush();
            } catch (e) {
                caughtError = e;
            }

            expect(sendStub).to.have.callCount(PUT_RECORDS_MAX_ATTEMPTS);
            expect(PUT_RECORDS_MAX_ATTEMPTS).to.equal(3);
            expect(caughtError).to.be.instanceOf(PartialPutRecordsError);
            expect(caughtError.notDelivered).to.equal(1);
            expect(caughtError.total).to.equal(3);
            expect(caughtError.reasons).to.deep.equal(["ProvisionedThroughputExceededException"]);
            expect(caughtError.message).to.equal(
                "Kinesis refused 1 of 3 record(s): ProvisionedThroughputExceededException"
            );
        });

        it("Tests that a retry that throws rejects with the count of records not delivered.", async () => {
            sendStub.onCall(0).resolves({ FailedRecordCount: 2, Records: [refused, refused, accepted] });
            sendStub.onCall(1).rejects(new Error("socket hang up"));

            let caughtError: PartialPutRecordsError;
            try {
                await streamWithEvents().flush();
            } catch (e) {
                caughtError = e;
            }

            expect(sendStub).to.have.been.calledTwice;
            expect(caughtError).to.be.instanceOf(PartialPutRecordsError);
            expect(caughtError.notDelivered).to.equal(2);
            expect(caughtError.total).to.equal(3);
            expect(caughtError.reasons).to.deep.equal(["socket hang up"]);
        });

        it("Tests that it rejects without a retry when the answer does not say which records were refused.", async () => {
            sendStub.resolves({ FailedRecordCount: 2 });

            let caughtError: PartialPutRecordsError;
            try {
                await streamWithEvents().flush();
            } catch (e) {
                caughtError = e;
            }

            expect(sendStub).to.have.been.calledOnce;
            expect(caughtError).to.be.instanceOf(PartialPutRecordsError);
            expect(caughtError.notDelivered).to.equal(2);
            expect(caughtError.total).to.equal(3);
        });

        it("Tests that an error thrown by the first PutRecords is passed on as it is.", async () => {
            const failure = new Error("Stream not found");
            sendStub.rejects(failure);

            let caughtError: Error;
            try {
                await streamWithEvents().flush();
            } catch (e) {
                caughtError = e;
            }

            expect(sendStub).to.have.been.calledOnce;
            expect(caughtError).to.equal(failure);
        });
    });
});
