// A standalone public service. No admin bindings, personal data, or GitHub credentials.
import ids from './published-ids.json' with {type:'json'};
import {createPopularityWorker} from './counter.mjs';
export default createPopularityWorker(ids);
