/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AudioRecorder } from './components/AudioRecorder';
import { ParentAvatar } from './components/ParentAvatar';
import { analyzeAssessmentAudio, followUpCommunication, AssessmentFeedback, generateSessionSummary } from './services/geminiService';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, Heart, Brain, ArrowLeft, Sparkles, CheckCircle2, MessageCircle, Download, FileText, Flag, Users } from 'lucide-react';
import { generateLogo } from './services/logoService';

interface HistoryItem {
  speaker: 'Student' | 'Parent';
  text: string;
  timestamp: string;
}

export default function App() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<AssessmentFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<string | null>(null);
  const [isFollowUpMode, setIsFollowUpMode] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [sessionSummary, setSessionSummary] = useState<string | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [reflection, setReflection] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    const fetchLogo = async () => {
      const url = await generateLogo();
      setLogoUrl(url);
    };
    fetchLogo();
  }, []);

  useEffect(() => {
    if (result) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [result]);

  const handleRecordingComplete = async (blob: Blob) => {
    setIsProcessing(true);
    setError(null);
    
    try {
      // Explicitly convert blob to base64 for multimodal delivery
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64data = reader.result as string;
          resolve(base64data.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      
      const performAnalysis = async (retryCount = 0): Promise<AssessmentFeedback> => {
        try {
          if (isFollowUpMode && selectedQuestion) {
            return await followUpCommunication(base64Content, 'audio/wav', result?.parentReaction || "", selectedQuestion);
          } else {
            return await analyzeAssessmentAudio(base64Content, 'audio/wav');
          }
        } catch (err) {
          if (retryCount < 1) {
            console.warn("Analysis failed, retrying once...");
            return await performAnalysis(retryCount + 1);
          }
          throw err;
        }
      };

      try {
        const feedback = await performAnalysis();
        
        const timestamp = new Date().toLocaleTimeString();
        const newHistory: HistoryItem[] = [
          ...history,
          { speaker: 'Student', text: feedback.studentTranscript, timestamp },
          { speaker: 'Parent', text: feedback.parentReaction, timestamp }
        ];
        
        setHistory(newHistory);
        setResult(feedback);
        setIsFollowUpMode(false);
        setSelectedQuestion(null);
      } catch (err) {
        setError("Failed to analyze the audio. Please try again.");
        console.error(err);
      } finally {
        setIsProcessing(false);
      }
    } catch (err) {
      setError("An error occurred while processing the audio.");
      console.error(err);
      setIsProcessing(false);
    }
  };

  const finishSession = async () => {
    setIsSummarizing(true);
    try {
      const summary = await generateSessionSummary(history.map(h => ({ speaker: h.speaker, text: h.text })));
      setSessionSummary(summary);
    } catch (err) {
      setError("Failed to generate session summary.");
      console.error(err);
    } finally {
      setIsSummarizing(false);
    }
  };

  const downloadTranscript = () => {
    const transcriptText = history.map(h => `[${h.timestamp}] ${h.speaker}: ${h.text}`).join('\n\n');
    const summaryText = sessionSummary ? `\n\n--- SESSION SUMMARY ---\n\n${sessionSummary}` : '';
    const reflectionText = reflection ? `\n\n--- STUDENT REFLECTION ---\n\n${reflection}` : '';
    const fullText = `PRACTICE SESSION TRANSCRIPT\nGenerated: ${new Date().toLocaleString()}\n\n${transcriptText}${summaryText}${reflectionText}`;
    
    const blob = new Blob([fullText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `full-session-record-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadSummaryOnly = () => {
    const summaryText = sessionSummary ? `--- SESSION SUMMARY ---\n\n${sessionSummary}` : '';
    const reflectionText = reflection ? `\n\n--- STUDENT REFLECTION ---\n\n${reflection}` : '';
    const fullText = `PRACTICE SESSION SUMMARY & REFLECTION\nGenerated: ${new Date().toLocaleString()}\n\n${summaryText}${reflectionText}`;
    
    const blob = new Blob([fullText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-summary-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    setResult(null);
    setError(null);
    setSelectedQuestion(null);
    setIsFollowUpMode(false);
    setHistory([]);
    setSessionSummary(null);
    setReflection('');
  };

  const startFollowUp = (question: string) => {
    setSelectedQuestion(question);
    setIsFollowUpMode(true);
  };

  return (
    <div className="min-h-screen bg-black text-slate-100 font-sans selection:bg-red-900 selection:text-red-100">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-20 shadow-sm transition-all duration-300">
        <div className={`mx-auto flex items-center justify-start gap-8 transition-all duration-300 w-[1024px] ${result && !sessionSummary ? 'h-24' : 'h-[126px]'}`}>
          <div className="flex items-center h-full">
            {logoUrl ? (
              <div className="h-full w-[500px] flex items-center justify-start transition-all duration-300 bg-white overflow-hidden">
                <img 
                  src={logoUrl} 
                  alt="The DAPE Dialogue Lab Logo" 
                  className="h-full w-full object-contain object-left scale-110 origin-left"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : (
              <div className="flex items-center gap-4 bg-white">
                <div className="w-16 h-16 bg-white rounded-2xl overflow-hidden flex items-center justify-center border border-slate-100 shadow-sm">
                  <img 
                    src="https://img.icons8.com/color/96/dragon.png" 
                    alt="The DAPE Dialogue Lab Logo" 
                    className="w-12 h-12 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-slate-900 uppercase">The DAPE</h1>
                  <p className="text-sm text-red-500 font-bold uppercase tracking-[0.2em]">Dialogue Lab</p>
                </div>
              </div>
            )}
          </div>
          {(!result || sessionSummary) && (
            <div className="flex items-center gap-8 text-slate-900">
              <div className="flex items-center gap-2">
                <Brain size={30} className="text-red-600" />
                <span className="text-[15px] font-bold">Translate Jargon</span>
              </div>
              <div className="flex items-center gap-2">
                <Heart size={30} className="text-red-600" />
                <span className="text-[15px] font-bold">Build Empathy</span>
              </div>
              <div className="flex items-center gap-2">
                <Users size={30} className="text-red-600" />
                <span className="text-[15px] font-bold">Develop Communication</span>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-12">
        <AnimatePresence mode="wait">
          {sessionSummary ? (
            <motion.div
              key="summary"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-3xl mx-auto space-y-8"
            >
              <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
                <div className="bg-red-600 p-8 text-white">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                      <Flag size={20} />
                    </div>
                    <span className="text-sm font-bold uppercase tracking-widest opacity-80">Session Complete</span>
                  </div>
                  <h2 className="text-3xl font-bold">Practice Summary & Feedback</h2>
                </div>
                
                <div className="p-8 md:p-12 space-y-10">
                  <section className="prose prose-slate max-w-none prose-headings:text-slate-900 prose-headings:font-bold prose-p:text-slate-900 prose-li:text-slate-900">
                    <ReactMarkdown>{sessionSummary}</ReactMarkdown>
                  </section>

                  <section className="space-y-4 pt-8 border-t border-slate-100">
                    <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                      <Brain size={20} className="text-red-600" />
                      My Reflection
                    </h3>
                    <p className="text-sm text-slate-800">
                      Take a moment to reflect on the AI's feedback. What did you learn about your communication style?
                    </p>
                    <textarea
                      value={reflection}
                      onChange={(e) => setReflection(e.target.value)}
                      placeholder="Type your reflection here..."
                      className="w-full h-32 p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none transition-all text-slate-800 placeholder:text-slate-500"
                    />
                  </section>

                  <section className="space-y-4 pt-8 border-t border-slate-100">
                    <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                      <FileText size={20} className="text-red-600" />
                      Conversation History
                    </h3>
                    <div className="space-y-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                      {history.map((item, idx) => (
                        <div 
                          key={idx} 
                          className={`p-6 rounded-2xl ${item.speaker === 'Student' ? 'bg-red-50 border border-red-100 ml-8' : 'bg-white border border-slate-200 mr-8'}`}
                          aria-label={item.speaker === 'Student' ? 'Student Dialogue' : 'Parent Response'}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className={`text-sm font-bold uppercase tracking-wider ${item.speaker === 'Student' ? 'text-red-800' : 'text-slate-900'}`}>
                              {item.speaker}
                            </span>
                            <span className="text-xs text-slate-600">{item.timestamp}</span>
                          </div>
                          <p className={`text-base leading-relaxed ${item.speaker === 'Parent' ? 'text-[#000000]' : 'text-slate-900'}`}>
                            {item.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="bg-slate-50 p-8 border-t border-slate-100 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-4">
                  <button
                    onClick={downloadSummaryOnly}
                    className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-white hover:bg-slate-100 text-red-600 border border-red-200 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2"
                    aria-label="Download session summary as text"
                  >
                    <Download size={18} />
                    Download Summary
                  </button>
                  <button
                    onClick={downloadTranscript}
                    className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold shadow-lg shadow-red-200 transition-all flex items-center justify-center gap-2"
                    aria-label="Download full session record including transcript"
                  >
                    <Download size={18} />
                    Download Full Record
                  </button>
                  <button
                    onClick={reset}
                    className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold shadow-sm transition-all"
                    aria-label="Start a new session"
                  >
                    New Session
                  </button>
                </div>
              </div>
            </motion.div>
          ) : !result || isFollowUpMode ? (
            <motion.div
              key={isFollowUpMode ? "follow-up" : "practice"}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12"
            >
              <div className="text-center max-w-2xl mx-auto space-y-4">
                {isFollowUpMode ? (
                  <>
                    <h2 className="text-3xl font-extrabold text-white leading-tight">
                      Answering: <span className="text-red-600">"{selectedQuestion}"</span>
                    </h2>
                    <p className="text-lg text-white">
                      Record your follow-up explanation to address this specific concern.
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-4xl font-extrabold text-white leading-tight">
                      Practice sharing results with <span className="text-red-600">clarity and heart.</span>
                    </h2>
                    <p className="text-lg text-white">
                      Record your assessment summary. Our AI will listen from a parent's perspective and ask the questions they care about most.
                    </p>
                  </>
                )}
              </div>

              <AudioRecorder 
                onRecordingComplete={handleRecordingComplete} 
                isProcessing={isProcessing} 
              />

              {isFollowUpMode && (
                <div className="flex justify-center">
                  <button
                    onClick={() => setIsFollowUpMode(false)}
                    className="text-slate-600 hover:text-slate-800 font-medium flex items-center gap-2"
                  >
                    <ArrowLeft size={16} />
                    Cancel Follow-up
                  </button>
                </div>
              )}

              {error && (
                <div className="max-w-md mx-auto p-4 bg-rose-50 border border-rose-100 text-rose-700 rounded-2xl text-center text-sm font-medium">
                  {error}
                </div>
              )}

              {!isFollowUpMode && (
                <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto pt-8">
                  <div className="p-6 bg-white rounded-2xl border border-slate-100 shadow-sm space-y-3">
                    <div className="w-10 h-10 bg-red-50 text-red-600 rounded-lg flex items-center justify-center">
                      <Sparkles size={20} />
                    </div>
                    <h3 className="font-bold text-slate-900">Scenario Generator</h3>
                    <p className="text-sm text-slate-800 leading-relaxed">AI generates realistic follow-up questions based on your specific explanation.</p>
                  </div>
                  <div className="p-6 bg-white rounded-2xl border border-slate-100 shadow-sm space-y-3">
                    <div className="w-10 h-10 bg-red-50 text-red-600 rounded-lg flex items-center justify-center">
                      <Heart size={20} />
                    </div>
                    <h3 className="font-bold text-slate-900">Empathy Check</h3>
                    <p className="text-sm text-slate-800 leading-relaxed">Understand the emotional weight your words carry for families hearing them for the first time.</p>
                  </div>
                  <div className="p-6 bg-white rounded-2xl border border-slate-100 shadow-sm space-y-3">
                    <div className="w-10 h-10 bg-red-50 text-red-600 rounded-lg flex items-center justify-center">
                      <Brain size={20} />
                    </div>
                    <h3 className="font-bold text-slate-900">Jargon Translation</h3>
                    <p className="text-sm text-slate-800 leading-relaxed">Learn to turn "Standard Deviations" and "Percentiles" into meaningful life impacts.</p>
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-3xl mx-auto space-y-8"
            >
              <div className="flex items-center justify-between">
                <button
                  onClick={reset}
                  style={{ color: '#f9f2f2' }}
                  className="flex items-center gap-2 hover:text-red-600 font-medium transition-colors group"
                >
                  <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
                  Discard & Restart
                </button>
                <button
                  onClick={finishSession}
                  disabled={isSummarizing}
                  className="flex items-center gap-2 min-h-[44px] py-2 px-6 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold shadow-md transition-all disabled:opacity-50"
                  aria-label={isSummarizing ? 'Summarizing session' : 'Finish session and view summary'}
                >
                  {isSummarizing ? 'Summarizing...' : 'Finish Session'}
                  <CheckCircle2 size={18} />
                </button>
              </div>

              <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
                <div className="bg-red-600 p-8 text-white">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                          <MessageSquare size={20} style={{ color: '#020202' }} />
                        </div>
                        <span className="text-sm font-bold uppercase tracking-widest" style={{ color: '#070606' }}>Parent Feedback</span>
                      </div>
                      <h2 className="text-3xl font-bold">The Parent's Perspective</h2>
                    </div>
                  </div>
                </div>
                
                <div className="p-8 md:p-12 space-y-10">
                  <section className="space-y-8" aria-labelledby="parent-reaction-heading">
                    <div className="flex items-center gap-4 mb-6">
                      <Heart size={24} className="text-red-600" />
                      <h3 id="parent-reaction-heading" className="text-2xl font-bold text-slate-900 tracking-tight">The Parent's Reaction</h3>
                    </div>
                    
                    <div className="flex flex-col md:flex-row items-center md:items-start gap-12 p-8 bg-white rounded-[40px] border border-slate-200 shadow-inner text-[#000000]">
                      {/* Dynamic Avatar Component */}
                      <div className="shrink-0">
                        <ParentAvatar text={result.parentReaction} />
                      </div>

                      {/* Text Container for Accessibility */}
                      <div className="flex-1 space-y-4">
                        <div className="prose prose-slate max-w-none prose-headings:text-[#000000] prose-headings:font-bold prose-p:text-[#000000] prose-p:text-base prose-li:text-[#000000] prose-li:text-base prose-strong:text-[#000000] prose-em:text-[#000000]">
                          <ReactMarkdown>{result.parentReaction}</ReactMarkdown>
                        </div>
                        <div className="pt-4 border-t border-slate-200">
                          <p className="text-xs font-bold uppercase tracking-widest text-[#000000]">Audio/Visual Synchronized Feedback Enabled</p>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-6" aria-labelledby="follow-up-heading">
                    <h3 id="follow-up-heading" className="text-xl font-bold text-slate-900 flex items-center gap-2">
                      <Sparkles size={20} className="text-red-600" />
                      Follow-up Questions
                    </h3>
                    <div className="grid gap-4">
                      {result.followUpQuestions.map((question, idx) => (
                        <div 
                          key={idx}
                          className="group p-6 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-300 rounded-2xl transition-all duration-300 flex items-start justify-between gap-4"
                        >
                          <div className="flex gap-4">
                            <div className="mt-1 w-8 h-8 bg-white border border-slate-300 rounded-full flex items-center justify-center text-sm font-bold text-slate-700 group-hover:text-red-600 group-hover:border-red-600 transition-colors shrink-0">
                              {idx + 1}
                            </div>
                            <p className="text-[#000000] text-base font-semibold leading-relaxed">
                              {question}
                            </p>
                          </div>
                          <button
                            onClick={() => startFollowUp(question)}
                            className="shrink-0 flex items-center gap-2 min-h-[44px] py-2 px-6 bg-white hover:bg-red-600 text-red-700 hover:text-white border border-red-200 hover:border-red-600 rounded-xl text-base font-bold shadow-sm transition-all"
                            aria-label={`Answer follow-up question ${idx + 1}`}
                          >
                            <MessageCircle size={18} />
                            Answer This
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="max-w-5xl mx-auto px-4 py-12 text-center text-slate-600 text-sm border-t border-slate-800 mt-12">
        <p>© 2026 The DAPE Dialogue Lab. Helping professionals connect with families.</p>
      </footer>
    </div>
  );
}
