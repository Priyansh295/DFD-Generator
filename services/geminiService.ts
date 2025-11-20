import { GoogleGenAI, Type } from "@google/genai";
import { GEMINI_MODEL } from "../constants";
import { ParsedResponse, SystemInput, DFDLevel, DFDFeatures } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Validates and sanitizes the DFD data.
 * Ensures flows follow "Source -> Target : Label" format.
 */
const validateAndSanitizeDFD = (data: DFDFeatures, level: DFDLevel): DFDFeatures => {
  const validFlows: string[] = [];

  data.data_flows.forEach(flow => {
    // Remove numbering "1. "
    let cleanFlow = flow.replace(/^\d+[\.\)]\s*/, ''); 
    
    // Normalize arrows
    cleanFlow = cleanFlow.replace(/\s*→\s*/g, ' -> ');

    const parts = cleanFlow.split('->');
    if (parts.length < 2) return;

    const source = parts[0].trim();
    let targetAndLabel = parts[1].trim();
    let label = '';

    // Check for label separator ":"
    // Format: "Source -> Target : Label"
    if (targetAndLabel.includes(':')) {
        const split = targetAndLabel.split(':');
        targetAndLabel = split[0].trim();
        label = split.slice(1).join(':').trim();
    } else if (targetAndLabel.includes('[')) {
        // Alternative format: "Source -> Target [Label]"
        const split = targetAndLabel.split('[');
        targetAndLabel = split[0].trim();
        label = split[1].replace(']', '').trim();
    }

    // Reconstruct in a standard format for the Graph component
    if (label) {
        validFlows.push(`${source} -> ${targetAndLabel} : ${label}`);
    } else {
        validFlows.push(`${source} -> ${targetAndLabel}`);
    }
  });

  return {
    ...data,
    data_flows: validFlows
  };
};

export const generateDFD = async (input: SystemInput, level: DFDLevel = 'level-1'): Promise<ParsedResponse> => {
  const contextPrompt = `
    MODE: CONTEXT DIAGRAM (Level -1)
    - The entire system must be represented as ONE single Process named "System".
    - Do NOT list internal processes like "Login" or "Checkout".
    - Do NOT list internal Data Stores.
    - Show only External Entities connecting to the "System".
    - Trust Boundaries: "External" vs "System".
  `;

  const level1Prompt = `
    MODE: LEVEL 1 DFD (Detailed)
    - Break down the system into specific Processes (e.g., "Login", "Search", "Process Payment").
    - Identify specific Data Stores (e.g., "User DB", "Order DB", "Product DB").
    - Trust Boundaries: "External" (Internet), "DMZ/Application" (Web Tier), "Trusted/Data" (Database Tier).
  `;

  const prompt = `
    You are an expert Security Architect. Generate a Data Flow Diagram (DFD) for the system described below.

    System Input:
    ${JSON.stringify(input, null, 2)}

    ${level === 'context' ? contextPrompt : level1Prompt}

    STRICT GRAPH RULES:
    1. Flows represent data movement.
    2. Syntax for flows: "Source -> Target : Data Description". 
       Example: "User -> Login Process : Credentials", "Login Process -> User DB : Query".
    3. External Entity -> Process -> Data Store.
    4. NEVER connect External Entity directly to Data Store.
    
    CRITICAL ANTI-HALLUCINATION INSTRUCTIONS:
    1. STRICT ADHERENCE: You must ONLY use entities, users, third-party services, and features EXPLICITLY listed in the "System Input".
    2. NO INVENTION: Do not invent "Admin" users if not in 'users'. Do not add "Email Server" if not in 'thirdpartyservices'. Do not add "Registration" process if 'keyfeatures' only says "Login".
    3. NO PRESUMPTIONS: Even if a system typically has a feature (e.g., "Forgot Password"), if it is NOT in the input, do NOT include it.
    4. DATA TYPES: Only use data types mentioned in 'sensitivedata' or implied directly by 'keyfeatures'.

    OUTPUT FORMAT (JSON):
    {
      "dfd_features": {
        "external_entities": ["List of actors/systems"],
        "processes": ["List of active verbs"],
        "data_stores": ["List of databases"],
        "data_flows": ["Source -> Target : Label"],
        "trust_boundaries": [
           { "name": "External", "components": ["User", "Stripe"] },
           { "name": "Application", "components": ["Login", "System"] }
        ],
        "deployment": "Summary string",
        "piidata": ["List of sensitive data"]
      },
      "drawio_xml": "Valid XML string for Draw.io"
    }
  `;

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
            type: Type.OBJECT,
            properties: {
                dfd_features: {
                    type: Type.OBJECT,
                    properties: {
                        external_entities: { type: Type.ARRAY, items: { type: Type.STRING } },
                        processes: { type: Type.ARRAY, items: { type: Type.STRING } },
                        data_stores: { type: Type.ARRAY, items: { type: Type.STRING } },
                        data_flows: { type: Type.ARRAY, items: { type: Type.STRING } },
                        deployment: { type: Type.STRING },
                        piidata: { type: Type.ARRAY, items: { type: Type.STRING } },
                        trust_boundaries: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              name: { type: Type.STRING },
                              components: { type: Type.ARRAY, items: { type: Type.STRING } }
                            },
                            required: ["name", "components"]
                          }
                        }
                    },
                    required: ["external_entities", "processes", "data_stores", "data_flows", "trust_boundaries"]
                },
                drawio_xml: { type: Type.STRING }
            },
            required: ["dfd_features", "drawio_xml"]
        }
      },
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");
    
    const rawResponse = JSON.parse(text) as ParsedResponse;

    // Apply Validation
    rawResponse.dfd_features = validateAndSanitizeDFD(rawResponse.dfd_features, level);

    return rawResponse;
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};