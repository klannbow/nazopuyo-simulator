import { Solver } from './solver.js';

let solver;
onmessage = ({ data }) => {
  if (data.problem) solver = new Solver(data.problem);
  else postMessage({ answer: solver.search(data.depth, data.root) });
};
