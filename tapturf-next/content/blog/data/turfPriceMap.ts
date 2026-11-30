import type { PriceMap } from "../../../lib/blog/priceMap";

// Written by scripts/blog-price-map.mjs from the reads in scripts/blog-price-map.sql
// (TapTurf database, 30 Nov 2026, read only). Do not edit by hand: run the script again.
export const PRICE_MAP: PriceMap = {
  asOf: "2026-11-30",
  minPriced: 10,
  cities: [
    {
      id: "nashik",
      name: "Nashik",
      priced: 24,
      listed: 67,
      median: 600,
      low: 300,
      high: 900
    },
    {
      id: "vijayawada",
      name: "Vijayawada",
      priced: 28,
      listed: 32,
      median: 800,
      low: 378,
      high: 1400
    },
    {
      id: "visakhapatnam",
      name: "Visakhapatnam",
      priced: 26,
      listed: 30,
      median: 800,
      low: 500,
      high: 2000
    },
    {
      id: "hyderabad",
      name: "Hyderabad",
      priced: 331,
      listed: 432,
      median: 900,
      low: 299,
      high: 4400
    },
    {
      id: "patna",
      name: "Patna",
      priced: 11,
      listed: 20,
      median: 925,
      low: 699,
      high: 1500
    },
    {
      id: "chennai",
      name: "Chennai",
      priced: 50,
      listed: 139,
      median: 1000,
      low: 400,
      high: 3500
    },
    {
      id: "kochi",
      name: "Kochi",
      priced: 23,
      listed: 45,
      median: 1000,
      low: 500,
      high: 1800
    },
    {
      id: "pune",
      name: "Pune",
      priced: 173,
      listed: 352,
      median: 1000,
      low: 200,
      high: 3000
    },
    {
      id: "bangalore",
      name: "Bangalore",
      priced: 291,
      listed: 383,
      median: 1100,
      low: 300,
      high: 3200
    },
    {
      id: "lucknow",
      name: "Lucknow",
      priced: 35,
      listed: 51,
      median: 1100,
      low: 699,
      high: 3000
    },
    {
      id: "ahmedabad",
      name: "Ahmedabad",
      priced: 22,
      listed: 115,
      median: 1200,
      low: 700,
      high: 3000
    },
    {
      id: "noida",
      name: "Noida",
      priced: 16,
      listed: 65,
      median: 1200,
      low: 480,
      high: 2500
    },
    {
      id: "gurgaon",
      name: "Gurgaon",
      priced: 12,
      listed: 73,
      median: 1250,
      low: 280,
      high: 2500
    },
    {
      id: "mumbai",
      name: "Mumbai",
      priced: 19,
      listed: 255,
      median: 1250,
      low: 700,
      high: 3500
    },
    {
      id: "dehradun",
      name: "Dehradun",
      priced: 21,
      listed: 36,
      median: 1300,
      low: 599,
      high: 2150
    },
    {
      id: "delhi",
      name: "Delhi",
      priced: 21,
      listed: 121,
      median: 1500,
      low: 240,
      high: 3000
    }
  ],
  top: {
    rate: 4400,
    when: "evening",
    name: "Meridian Tightend Sports Arena",
    area: "Madhapur",
    city: "Hyderabad",
    slug: "meridian-tightend-sports-arena-madhapur",
    morning: 3600
  },
  next: {
    rate: 3500,
    cities: [
      "Chennai",
      "Hyderabad",
      "Kolkata",
      "Mumbai"
    ]
  }
};
