import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Mail, Send, MessageSquare, Globe, Loader2, CheckCircle } from 'lucide-react';

export default function Contact() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    // Simulate sending
    await new Promise((r) => setTimeout(r, 1500));
    setSent(true);
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-dark-900">
      <div className="fixed inset-0 bg-gradient-to-br from-blue-950/20 via-dark-900 to-purple-950/10 pointer-events-none" />

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center gap-4 mb-12">
          <button
            onClick={() => navigate('/')}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50 transition-all"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-white">Contact Us</h1>
            <p className="text-slate-500 mt-1">We'd love to hear from you</p>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {/* Contact Info */}
          <div className="space-y-6">
            <div className="relative rounded-xl overflow-hidden">
              <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30">
                <div className="w-full h-full rounded-xl bg-dark-800/95" />
              </div>
              <div className="relative z-10 p-6">
                <div className="w-10 h-10 rounded-lg bg-blue-500/15 flex items-center justify-center mb-4">
                  <Mail size={20} className="text-blue-400" />
                </div>
                <h3 className="text-sm font-semibold text-white mb-1">Email</h3>
                <p className="text-sm text-slate-400">support@skillitbd.com</p>
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden">
              <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30">
                <div className="w-full h-full rounded-xl bg-dark-800/95" />
              </div>
              <div className="relative z-10 p-6">
                <div className="w-10 h-10 rounded-lg bg-purple-500/15 flex items-center justify-center mb-4">
                  <MessageSquare size={20} className="text-purple-400" />
                </div>
                <h3 className="text-sm font-semibold text-white mb-1">Live Chat</h3>
                <p className="text-sm text-slate-400">Available 9am - 6pm BST</p>
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden">
              <div className="absolute inset-0 rounded-xl p-[1px] bg-gradient-to-br from-blue-500/30 via-purple-500/15 to-pink-500/30">
                <div className="w-full h-full rounded-xl bg-dark-800/95" />
              </div>
              <div className="relative z-10 p-6">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/15 flex items-center justify-center mb-4">
                  <Globe size={20} className="text-emerald-400" />
                </div>
                <h3 className="text-sm font-semibold text-white mb-1">Social</h3>
                <p className="text-sm text-slate-400">@skillitbd on all platforms</p>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="md:col-span-2">
            <div className="relative rounded-2xl overflow-hidden">
              <div className="absolute inset-0 rounded-2xl p-[1px] bg-gradient-to-br from-blue-500/40 via-purple-500/20 to-pink-500/40">
                <div className="w-full h-full rounded-2xl bg-dark-800/95 backdrop-blur-sm" />
              </div>

              <div className="relative z-10 p-8">
                {sent ? (
                  <div className="text-center py-12">
                    <div className="flex justify-center mb-4">
                      <div className="w-16 h-16 rounded-full bg-emerald-500/15 flex items-center justify-center">
                        <CheckCircle size={32} className="text-emerald-400" />
                      </div>
                    </div>
                    <h3 className="text-xl font-bold text-white mb-2">Message Sent!</h3>
                    <p className="text-slate-400 text-sm mb-6">We'll get back to you within 24 hours.</p>
                    <button
                      onClick={() => { setSent(false); setForm({ name: '', email: '', subject: '', message: '' }); }}
                      className="text-blue-400 hover:text-blue-300 text-sm font-medium transition-colors"
                    >
                      Send another message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid sm:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-slate-400 mb-1.5">Name</label>
                        <input
                          type="text"
                          value={form.name}
                          onChange={(e) => handleChange('name', e.target.value)}
                          placeholder="Your name"
                          required
                          className="w-full px-4 py-3 bg-dark-700/50 border border-slate-700/50 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-400 mb-1.5">Email</label>
                        <input
                          type="email"
                          value={form.email}
                          onChange={(e) => handleChange('email', e.target.value)}
                          placeholder="you@example.com"
                          required
                          className="w-full px-4 py-3 bg-dark-700/50 border border-slate-700/50 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1.5">Subject</label>
                      <input
                        type="text"
                        value={form.subject}
                        onChange={(e) => handleChange('subject', e.target.value)}
                        placeholder="How can we help?"
                        required
                        className="w-full px-4 py-3 bg-dark-700/50 border border-slate-700/50 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1.5">Message</label>
                      <textarea
                        value={form.message}
                        onChange={(e) => handleChange('message', e.target.value)}
                        placeholder="Tell us more about your inquiry..."
                        required
                        rows={5}
                        className="w-full px-4 py-3 bg-dark-700/50 border border-slate-700/50 rounded-xl text-sm text-white placeholder-slate-600 resize-none focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-medium text-sm hover:opacity-90 disabled:opacity-40 transition-all shadow-[0_0_20px_rgba(59,130,246,0.2)]"
                    >
                      {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                      {loading ? 'Sending...' : 'Send Message'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
