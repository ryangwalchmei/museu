import { featureCatalog } from "./feature-catalog";

const availableFeatures = new Set<string>(Object.keys(featureCatalog));

export default Object.freeze(availableFeatures);
