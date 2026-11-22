import React from 'react';
import './NeuTabs.scss';

export default function NeuTabs({
  tabs = [], // [{ id, label, icon, badge }]
  activeTab,
  onChange,
  className = '',
}) {
  return (
    <div className={`neu-tabs ${className}`}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            className={`neu-tabs__item ${isActive ? 'neu-tabs__item--active' : ''}`}
            onClick={() => onChange && onChange(tab.id)}
          >
            {tab.icon && <span className="neu-tabs__icon">{tab.icon}</span>}
            <span className="neu-tabs__label">{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="neu-tabs__badge">{tab.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
