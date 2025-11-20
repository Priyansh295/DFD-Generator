import React, { useState } from 'react';
import { generateDFD } from './services/geminiService';
import { DEFAULT_INPUT } from './constants';
import { SystemInput, ParsedResponse, DFDLevel } from './types';
import DFDGraph from './components/DFDGraph';
import { 
  Play, 
  Code, 
  FileJson, 
  Network, 
  Copy, 
  Check, 
  Loader2,
  AlertCircle,
  Layers,
  Download,
  Info,
  X
} from 'lucide-react';

export default function App() {
  const [inputJson, setInputJson] = useState<string>(JSON.stringify(DEFAULT_INPUT.structured_input, null, 2));
  const [parsedData, setParsedData] = useState<ParsedResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'graph' | 'json' | 'xml'>('graph');
  const [copied, setCopied] = useState(false);
  const [dfdLevel, setDfdLevel] = useState<DFDLevel>('level-1');
  const [showSchemaGuide, setShowSchemaGuide] = useState(false);

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      let parsedInput: SystemInput;
      try {
        const raw = JSON.parse(inputJson);
        parsedInput = raw.structured_input || raw; 
      } catch (e) {
        throw new Error("Invalid JSON in input field.");
      }

      const result = await generateDFD(parsedInput, dfdLevel);
      setParsedData(result);
      setActiveTab('graph');
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadXML = () => {
    if (!parsedData?.drawio_xml) return;
    const blob = new Blob([parsedData.drawio_xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dfd-model.drawio';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const SchemaGuide = () => (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="schema-title">
      <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-lg w-full shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-800/50 rounded-t-xl">
          <h3 id="schema-title" className="font-semibold text-slate-200 flex items-center gap-2">
            <Code className="w-5 h-5 text-indigo-400" /> JSON Schema Guide
          </h3>
          <button 
            onClick={() => setShowSchemaGuide(false)}
            className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 space-y-4 custom-scrollbar">
          <p className="text-xs text-slate-400">
            Provide a JSON object with the keys below. The better your input, the more accurate the DFD.
          </p>
          
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <code className="text-sm font-bold text-indigo-300">users</code>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded">Array&lt;String&gt;</span>
              </div>
              <p className="text-xs text-slate-400">Actors interacting with the system.</p>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-950/50 p-1.5 rounded border border-slate-800">
                "Customers", "Admins", "Vendors"
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <code className="text-sm font-bold text-indigo-300">systempurpose</code>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded">String</span>
              </div>
              <p className="text-xs text-slate-400">High-level summary of what the system does.</p>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-950/50 p-1.5 rounded border border-slate-800">
                "E-commerce platform for digital goods"
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <code className="text-sm font-bold text-indigo-300">keyfeatures</code>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded">String</span>
              </div>
              <p className="text-xs text-slate-400">Major functional capabilities to be modeled as processes.</p>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-950/50 p-1.5 rounded border border-slate-800">
                "Login, Checkout, Report Generation, Inventory Management"
              </div>
            </div>

             <div className="space-y-1">
              <div className="flex items-center justify-between">
                <code className="text-sm font-bold text-indigo-300">hostingenvironment</code>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded">String</span>
              </div>
              <p className="text-xs text-slate-400">Where the system infrastructure lives.</p>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-950/50 p-1.5 rounded border border-slate-800">
                "AWS Cloud (EC2, RDS)", "On-premise Data Center"
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <code className="text-sm font-bold text-indigo-300">sensitivedata</code>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded">String</span>
              </div>
              <p className="text-xs text-slate-400">Critical data assets that flow through the system.</p>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-950/50 p-1.5 rounded border border-slate-800">
                "PII, Credit Card Numbers, Health Records"
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <code className="text-sm font-bold text-indigo-300">thirdpartyservices</code>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded">Array&lt;String&gt;</span>
              </div>
              <p className="text-xs text-slate-400">External systems the application connects to.</p>
              <div className="text-[10px] text-slate-500 font-mono bg-slate-950/50 p-1.5 rounded border border-slate-800">
                "Stripe", "Google Maps", "Salesforce"
              </div>
            </div>
          </div>
        </div>
        <div className="p-4 border-t border-slate-800 bg-slate-900/50 rounded-b-xl text-center">
             <button 
                onClick={() => setShowSchemaGuide(false)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs px-6 py-2 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-label="Close guide"
             >
                Close Guide
             </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-indigo-500/30 flex flex-col">
      {showSchemaGuide && <SchemaGuide />}
      
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-sm sticky top-0 z-50" role="banner">
        <div className="max-w-[1800px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg">
              <Network className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-white tracking-tight">DFD Generator Pro</h1>
              <p className="text-xs text-slate-400">AI-Powered System Modeling</p>
            </div>
          </div>
          <a href="https://draw.io" target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500" aria-label="Open draw.io">
            Use Output in Draw.io &rarr;
          </a>
        </div>
      </header>

      <main className="max-w-[1800px] mx-auto px-6 py-6 grid lg:grid-cols-12 gap-6 flex-grow w-full">
        {/* Input Section */}
        <div className="lg:col-span-3 flex flex-col gap-4 h-[calc(100vh-8rem)] min-h-[600px]">
          <div className="flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <Code className="w-4 h-4" /> Input JSON
                </h2>
                <button 
                    onClick={() => setShowSchemaGuide(true)}
                    className="text-slate-500 hover:text-indigo-400 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    title="View Schema Guide"
                    aria-label="View schema guide"
                >
                    <Info className="w-4 h-4" />
                </button>
            </div>
            <button
              onClick={() => setInputJson(JSON.stringify(DEFAULT_INPUT.structured_input, null, 2))}
              className="text-xs text-slate-500 hover:text-indigo-400 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
              aria-label="Reset input to default"
            >
              Reset Default
            </button>
          </div>

          {/* Level Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900 border border-slate-800 rounded-lg flex-shrink-0" role="radiogroup" aria-label="DFD Level">
             <button 
                onClick={() => setDfdLevel('context')}
                className={`flex items-center justify-center gap-2 text-xs py-2 rounded transition-colors font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 ${dfdLevel === 'context' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                role="radio"
                aria-checked={dfdLevel === 'context'}
                aria-label="Context"
             >
                <Layers className="w-3 h-3" />
                Context
             </button>
             <button 
                onClick={() => setDfdLevel('level-1')}
                 className={`flex items-center justify-center gap-2 text-xs py-2 rounded transition-colors font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 ${dfdLevel === 'level-1' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                 role="radio"
                 aria-checked={dfdLevel === 'level-1'}
                 aria-label="Level 1"
             >
                <Layers className="w-3 h-3" />
                Level 1
             </button>
          </div>
          
          <div className="flex-grow relative group min-h-0">
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 to-purple-500/10 rounded-xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"></div>
            <textarea
              value={inputJson}
              onChange={(e) => setInputJson(e.target.value)}
              className="w-full h-full bg-slate-900/80 border border-slate-800 rounded-xl p-4 font-mono text-xs text-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 resize-none shadow-xl transition-all placeholder:text-slate-600 custom-scrollbar"
              placeholder="// Paste your structured system JSON here..."
              aria-label="System input JSON"
            />
          </div>

          <button
            onClick={handleGenerate}
            disabled={loading}
            className={`
              flex-shrink-0 relative overflow-hidden rounded-xl p-4 font-semibold text-white shadow-lg transition-all
              ${loading ? 'bg-slate-800 cursor-not-allowed' : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:shadow-indigo-500/25 hover:scale-[1.02] active:scale-[0.98]'}
            `}
            aria-label="Generate Data Flow Diagram"
            aria-busy={loading}
          >
            <div className="flex items-center justify-center gap-2 relative z-10">
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  <span>Generate DFD</span>
                </>
              )}
            </div>
          </button>

          {error && (
            <div className="flex-shrink-0 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs flex items-start gap-2" role="alert" aria-live="polite">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}
        </div>

        {/* Output Section */}
        <div className="lg:col-span-9 flex flex-col h-[calc(100vh-8rem)] min-h-[600px] bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
            {!parsedData ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 p-12 text-center">
                <div className="w-24 h-24 bg-slate-800 rounded-full flex items-center justify-center mb-6 animate-pulse">
                  <Network className="w-12 h-12 opacity-50" />
                </div>
                <h3 className="text-xl font-semibold text-slate-300 mb-2">Ready to Generate</h3>
                <p className="max-w-md mx-auto">Paste your system description JSON on the left, select a DFD Level, and hit Generate to visualize your Data Flow Diagram.</p>
              </div>
            ) : (
              <>
                <div className="flex border-b border-slate-800 bg-slate-900 px-2 flex-shrink-0" role="tablist" aria-label="Output tabs">
                  <button
                    onClick={() => setActiveTab('graph')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      activeTab === 'graph' 
                      ? 'border-indigo-500 text-indigo-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                    role="tab"
                    aria-selected={activeTab === 'graph'}
                    aria-controls="panel-graph"
                    id="tab-graph"
                  >
                    <Network className="w-4 h-4" /> Visual Graph
                  </button>
                  <button
                    onClick={() => setActiveTab('json')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      activeTab === 'json' 
                      ? 'border-indigo-500 text-indigo-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                    role="tab"
                    aria-selected={activeTab === 'json'}
                    aria-controls="panel-json"
                    id="tab-json"
                  >
                    <FileJson className="w-4 h-4" /> Features JSON
                  </button>
                  <button
                    onClick={() => setActiveTab('xml')}
                    className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                      activeTab === 'xml' 
                      ? 'border-indigo-500 text-indigo-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-300'
                    }`}
                    role="tab"
                    aria-selected={activeTab === 'xml'}
                    aria-controls="panel-xml"
                    id="tab-xml"
                  >
                    <Code className="w-4 h-4" /> Draw.io XML
                  </button>
                </div>

                <div className="flex-grow relative overflow-hidden bg-slate-950 min-h-0">
                  {activeTab === 'graph' && (
                    <div role="tabpanel" id="panel-graph" aria-labelledby="tab-graph" className="h-full">
                      <DFDGraph data={parsedData.dfd_features} />
                    </div>
                  )}

                  {activeTab === 'json' && (
                    <div className="h-full overflow-auto p-4 custom-scrollbar" role="tabpanel" id="panel-json" aria-labelledby="tab-json">
                      <div className="flex justify-end mb-2">
                        <button
                           onClick={() => handleCopy(JSON.stringify(parsedData.dfd_features, null, 2))}
                           className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 bg-slate-900 border border-slate-700 px-3 py-1.5 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           aria-label="Copy JSON"
                        >
                          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copied ? "Copied!" : "Copy JSON"}
                        </button>
                      </div>
                      <pre className="font-mono text-sm text-emerald-400 whitespace-pre-wrap">
                        {JSON.stringify(parsedData.dfd_features, null, 2)}
                      </pre>
                    </div>
                  )}

                  {activeTab === 'xml' && (
                    <div className="h-full overflow-auto p-4 custom-scrollbar" role="tabpanel" id="panel-xml" aria-labelledby="tab-xml">
                      <div className="flex justify-end mb-2 gap-2">
                         <button
                           onClick={handleDownloadXML}
                           className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 bg-slate-900 border border-slate-700 px-3 py-1.5 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           aria-label="Download XML file"
                         >
                           <Download className="w-3 h-3" />
                           Download File
                         </button>
                         <button
                           onClick={() => handleCopy(parsedData.drawio_xml)}
                           className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 bg-slate-900 border border-slate-700 px-3 py-1.5 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
                           aria-label="Copy XML"
                        >
                          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copied ? "Copied!" : "Copy XML"}
                        </button>
                      </div>
                      <div className="p-3 bg-slate-900/50 rounded border border-slate-800 mb-4 text-xs text-slate-400">
                        <span className="font-semibold text-indigo-400">Instruction:</span> Download the file or copy the XML below, open <a href="https://draw.io" target="_blank" className="underline hover:text-indigo-300">draw.io</a>, and select <strong>File &gt; Open...</strong> (for file) or <strong>Extras &gt; Edit Diagram...</strong> (for text).
                      </div>
                      <pre className="font-mono text-xs text-slate-400 whitespace-pre-wrap break-all">
                        {parsedData.drawio_xml}
                      </pre>
                    </div>
                  )}
                </div>
              </>
            )}
        </div>
      </main>
    </div>
  );
}