// Shared policy for the editor and published games. Always use a fresh canvas per retry.
export const rendererRetryDelays:readonly number[]=[400,1000,2500,5000];
export const useStartupAntialias=(attempt:number,manualRecovery=false)=>!manualRecovery&&attempt<2;
