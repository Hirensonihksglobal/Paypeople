import React from 'react';
import NeuCard from './NeuCard.jsx';
import './NeuKpiCard.scss';

export default function NeuKpiCard({
  title,
  value,
  subtitle,
  icon,
  trend, // { direction: 'up' | 'down', text: '+4% vs last month' }
  color = 'blue', // 'blue' | 'green' | 'amber' | 'purple'
  className = '',
}) {
  return (
    <NeuCard hover className={`neu-kpi-card neu-kpi-card--${color} ${className}`}>
      <div className="neu-kpi-card__top">
        <span className="neu-kpi-card__title">{title}</span>
        {icon && <div className="neu-kpi-card__icon-box">{icon}</div>}
      </div>
      <div className="neu-kpi-card__value">{value}</div>
      {(subtitle || trend) && (
        <div className="neu-kpi-card__bottom">
          {trend && (
            <span className={`neu-kpi-card__trend neu-kpi-card__trend--${trend.direction}`}>
              {trend.direction === 'up' ? '↑' : '↓'} {trend.text}
            </span>
          )}
          {subtitle && <span className="neu-kpi-card__subtitle">{subtitle}</span>}
        </div>
      )}
    </NeuCard>
  );
}
