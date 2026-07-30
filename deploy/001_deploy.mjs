import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const CONTRACT = "0x88F40F4787EE5543B8911783489c9BAC62d2Fe98";

async function main() {
  const client = createClient({ chain: studionet });
  console.log("Deploying Deliberation Court to Studionet...");
  console.log("Contract:", CONTRACT);
  console.log("Network:", studionet.name);
  console.log("Chain ID:", studionet.id);
}

main().catch(console.error);
