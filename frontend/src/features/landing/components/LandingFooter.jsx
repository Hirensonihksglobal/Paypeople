import React from 'react'
import { Link } from 'react-router-dom'
import { Mail, MessageCircle, Phone, User } from 'lucide-react'
import logo from '../../../assets/paypeople-logo.png'

const PRODUCT_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#process' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
]

export default function LandingFooter() {
  return (
    <footer id="contact" className="lp-footer">
      <div className="lp-container">
        <div className="lp-footer-grid">
          <div>
            <div className="lp-footer-brand">
              <div className="lp-footer-logo">
                <img src={logo} alt="Paypeople logo" />
              </div>
              <span className="lp-footer-brandname">Paypeople</span>
            </div>
            <p className="lp-footer-tagline">
              Modern HR &amp; Payroll Operations Platform — from employee master data to
              validated payslips.
            </p>
          </div>
          <div className="lp-footer-col">
            <h4>Product</h4>
            <ul>
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
          <div className="lp-footer-col">
            <h4>Get Started</h4>
            <ul>
              <li>
                <Link to="/login">Launch App</Link>
              </li>
              <li>
                <Link to="/login">Demo Logins</Link>
              </li>
            </ul>
          </div>
          <div className="lp-footer-col">
            <h4>Contact Details</h4>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontSize: '14px' }}>
                <User size={15} style={{ color: '#2563eb', flexShrink: 0 }} />
                <strong>Hiren Soni</strong>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Mail size={15} style={{ color: '#2563eb', flexShrink: 0 }} />
                <a href="mailto:cahirensoni2001@gmail.com" title="Send Email">cahirensoni2001@gmail.com</a>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <MessageCircle size={15} style={{ color: '#16a34a', flexShrink: 0 }} />
                <a href="https://wa.me/919898243002" target="_blank" rel="noopener noreferrer" title="Chat on WhatsApp">
                  WhatsApp: +91 9898243002
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="lp-footer-bottom">
          <span>All Rights Reserved &copy; 2026 Paypeople</span>
          <span>Developed &amp; Maintained by Hiren Soni.</span>
        </div>
      </div>
    </footer>
  )
}
