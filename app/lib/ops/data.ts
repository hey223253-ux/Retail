import type { Location } from "./types";

export const defaultLocations: Location[] = [
  {
    id: "wh-east",
    type: "WAREHOUSE",
    name: "East Warehouse",
    zip: "10001",
    lat: 40.7506,
    lng: -73.9972,
    capabilities: {
      shipToHome: true,
      clickAndCollect: false,
      inStorePickup: false,
    },
    inventory: {
      "SKU-TSHIRT": 25,
      "SKU-SHOES": 6,
    },
  },
  {
    id: "wh-west",
    type: "WAREHOUSE",
    name: "West Warehouse",
    zip: "94105",
    lat: 37.7898,
    lng: -122.3942,
    capabilities: {
      shipToHome: true,
      clickAndCollect: false,
      inStorePickup: false,
    },
    inventory: {
      "SKU-TSHIRT": 20,
      "SKU-SHOES": 8,
    },
  },
  {
    id: "store-nyc-1",
    type: "STORE",
    name: "NYC Flagship",
    zip: "10001",
    lat: 40.751,
    lng: -73.99,
    capabilities: {
      shipToHome: false,
      clickAndCollect: true,
      inStorePickup: true,
    },
    inventory: {
      "SKU-TSHIRT": 2,
      "SKU-SHOES": 0,
    },
  },
  {
    id: "store-chi-1",
    type: "STORE",
    name: "Chicago Downtown",
    zip: "60601",
    lat: 41.8853,
    lng: -87.6229,
    capabilities: {
      shipToHome: false,
      clickAndCollect: true,
      inStorePickup: true,
    },
    inventory: {
      "SKU-TSHIRT": 4,
      "SKU-SHOES": 1,
    },
  },
  {
    id: "store-sf-1",
    type: "STORE",
    name: "SF Market",
    zip: "94105",
    lat: 37.79,
    lng: -122.39,
    capabilities: {
      shipToHome: false,
      clickAndCollect: true,
      inStorePickup: true,
    },
    inventory: {
      "SKU-TSHIRT": 1,
      "SKU-SHOES": 2,
    },
  },
];
