import { SystemInput } from "./types";

export const DEFAULT_INPUT: { structured_input: SystemInput } = {
  "structured_input": {
    "users": ["Customers", "Vendors"],
    "systempurpose": "Online grocery ordering and delivery system",
    "keyfeatures": "Login, Search Products, View Cart, Checkout and Pay, Track Order",
    "hostingenvironment": "AWS Cloud (EC2, RDS)",
    "sensitivedata": "Customer Name, Address, Credit Card Numbers, Order History",
    "thirdpartyservices": ["Stripe", "Google SSO", "Twilio"],
    "accessmethods": ["Web Browser", "Mobile App"],
    "cybercontrols": ["Encryption at rest", "WAF", "MFA"]
  }
};

export const GEMINI_MODEL = "gemini-2.5-flash";
