import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

void i18n.use(initReactI18next).init({
  resources: {
    en: {
      translation: {
        appName: 'Enterprise ERP',
        nav: {
          dashboard: 'Dashboard',
          purchaseOrders: 'Purchase Orders',
          approvals: 'Approvals Inbox',
        },
        po: {
          title: 'Purchase Orders',
          newAction: 'New Purchase Order',
          submitAction: 'Submit for Approval',
          approveAction: 'Approve Purchase Order',
          rejectAction: 'Reject',
          postAction: 'Post to Ledger',
        },
      },
    },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
