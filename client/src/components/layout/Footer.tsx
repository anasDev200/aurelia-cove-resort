import { Link } from 'react-router-dom';
import { useSettings } from '../../features/content/api';
import { useCurrency } from '../../features/currency/useCurrency';

export function Footer() {
  const { data: s } = useSettings();
  const { attribution, currency } = useCurrency();
  const contact = s?.contact ?? {};
  const hasContact = Boolean(contact.address || contact.phone || contact.email);
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div>
          <p className="brand">Aurelia Cove</p>
          <p className="tag">Where architecture meets tranquility.</p>
          {hasContact && (
            <address>
              {contact.address && <span>{contact.address}<br /></span>}
              {contact.phone && <span>Tel: <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.phone}</a><br /></span>}
              {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
            </address>
          )}
        </div>
        <nav aria-label="Explore">
          <Link to="/stay">Stay</Link>
          <Link to="/experiences">Experiences</Link>
          <Link to="/about">About</Link>
          <Link to="/faq">FAQ</Link>
        </nav>
        <nav aria-label="Legal">
          <Link to="/privacy-policy">Privacy policy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/cancellation-policy">Cancellation policy</Link>
        </nav>
      </div>
      <p className="hint">
        © {new Date().getFullYear()} Aurelia Cove Resort. Prices are charged in euro.
        {currency !== 'EUR' && attribution ? ` ${attribution}.` : ''}
      </p>
    </footer>
  );
}
