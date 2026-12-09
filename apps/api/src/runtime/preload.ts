import{executionEnvironment,readStagingConfig}from'./config.js';import{installStagingNetworkBoundary}from'./network.js';
if(executionEnvironment()==='staging')installStagingNetworkBoundary(readStagingConfig().binding);
