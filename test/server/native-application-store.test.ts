// @vitest-environment node

import { InMemoryNativeApplicationStore } from "../../src/server/data/in-memory-native-application-store.js";
import { nativeApplicationStoreContract } from "../support/native-application-store-contract.js";

const store = new InMemoryNativeApplicationStore();
nativeApplicationStoreContract(() => store);
