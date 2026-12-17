import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Users, UserCog, GitBranch, X } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { useToast } from '../../../components/ui/ToastContext.jsx';

function TreeNode({ node, level = 0, expandedIds, onToggle, onOpenProfile, onEditManager, canEdit }) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);

  return (
    <div style={{ marginLeft: level > 0 ? '26px' : '0', marginTop: '8px', position: 'relative' }}>
      {level > 0 && (
        <div
          style={{
            position: 'absolute',
            left: '-14px',
            top: '0',
            bottom: '50%',
            width: '14px',
            borderLeft: '2px solid #cbd5e1',
            borderBottom: '2px solid #cbd5e1',
            borderBottomLeftRadius: '6px',
          }}
        />
      )}
      <div
        onClick={() => onOpenProfile(node.id)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '10px 14px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          background: level === 0 ? '#f8fafc' : '#ffffff',
          cursor: 'pointer',
          boxShadow: '0 1px 2px rgba(15,23,42,0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggle(node.id);
              }}
              aria-label={isExpanded ? 'Collapse team' : 'Expand team'}
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#334155',
                flexShrink: 0,
              }}
            >
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : (
            <span style={{ width: '24px', display: 'inline-block', flexShrink: 0 }} />
          )}

          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              background: '#eff6ff',
              color: '#1d4ed8',
              fontWeight: 700,
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {(node.first_name?.[0] || '') + (node.last_name?.[0] || '')}
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{node.full_name}</strong>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>{node.employee_code}</span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: '#ecfdf5',
                  color: '#047857',
                }}
              >
                {node.years_of_service}
              </span>
            </div>
            <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
              <strong>{node.designation}</strong> &bull; {node.department}
              {hasChildren && (
                <span style={{ marginLeft: '8px', color: '#2563eb', fontWeight: 600 }}>
                  ({node.children.length} direct {node.children.length === 1 ? 'report' : 'reports'})
                </span>
              )}
            </div>
          </div>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditManager(node);
            }}
            style={{
              padding: '5px 10px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              fontSize: '11.5px',
              fontWeight: 600,
              color: '#334155',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
            }}
          >
            <UserCog size={13} /> Manager
          </button>
        )}
      </div>

      {hasChildren && isExpanded && (
        <div style={{ borderLeft: '2px dashed #e2e8f0', marginLeft: '12px', paddingLeft: '4px' }}>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              level={level + 1}
              expandedIds={expandedIds}
              onToggle={onToggle}
              onOpenProfile={onOpenProfile}
              onEditManager={onEditManager}
              canEdit={canEdit}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function EmployeeHierarchyTree({ canManageHierarchy = false }) {
  const navigate = useNavigate();
  const toast = useToast();

  const [hierarchy, setHierarchy] = useState({ roots: [], nodes: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [editingNode, setEditingNode] = useState(null);
  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadHierarchy = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/employees/hierarchy');
      const data = res.data?.data || { roots: [], nodes: [], total: 0 };
      setHierarchy(data);
      // Auto-expand top 2 levels on initial load
      const autoExpand = new Set();
      (data.roots || []).forEach((r) => {
        autoExpand.add(r.id);
        (r.children || []).forEach((c) => autoExpand.add(c.id));
      });
      setExpandedIds(autoExpand);
    } catch {
      toast.error('Failed to load organisation reporting hierarchy');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHierarchy();
  }, [loadHierarchy]);

  const toggleNode = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedIds(new Set((hierarchy.nodes || []).map((n) => n.id)));
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleSaveManager = async (e) => {
    e.preventDefault();
    if (!editingNode) return;
    setSaving(true);
    try {
      await api.patch(`/employees/${editingNode.id}`, {
        manager_id: selectedManagerId || null,
      });
      toast.success(`Reporting manager updated for ${editingNode.full_name}`);
      setEditingNode(null);
      await loadHierarchy();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Could not update reporting relationship');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="emp-list-card" style={{ padding: '24px', color: '#64748b' }}>
        Loading organisation hierarchy tree...
      </div>
    );
  }

  return (
    <div className="emp-list-card" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GitBranch size={18} color="#2357fe" />
          <div>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
              Organisation Reporting Hierarchy ({hierarchy.total} Employees)
            </h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
              Click any employee card to open their profile. Circular reporting paths are automatically blocked.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={expandAll} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
            Expand All
          </button>
          <button type="button" onClick={collapseAll} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
            Collapse All
          </button>
        </div>
      </div>

      {(hierarchy.roots || []).length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
          <Users size={28} style={{ opacity: 0.45 }} />
          <p>No active employees found in hierarchy.</p>
        </div>
      ) : (
        <div>
          {hierarchy.roots.map((root) => (
            <TreeNode
              key={root.id}
              node={root}
              level={0}
              expandedIds={expandedIds}
              onToggle={toggleNode}
              onOpenProfile={(id) => navigate(`/employees/${id}`)}
              onEditManager={(node) => {
                setEditingNode(node);
                setSelectedManagerId(node.manager_id || '');
              }}
              canEdit={canManageHierarchy}
            />
          ))}
        </div>
      )}

      {editingNode && (
        <div onClick={() => setEditingNode(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '14px', width: '100%', maxWidth: '420px', overflow: 'hidden' }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Assign Reporting Manager</h3>
              <button onClick={() => setEditingNode(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSaveManager}>
              <div style={{ padding: '1.2rem 1.25rem' }}>
                <p style={{ margin: '0 0 10px', fontSize: '0.85rem', color: '#475569' }}>
                  Select reporting manager for <strong>{editingNode.full_name}</strong> ({editingNode.employee_code}):
                </p>
                <select
                  value={selectedManagerId}
                  onChange={(e) => setSelectedManagerId(e.target.value)}
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                >
                  <option value="">— Top Level / No Reporting Manager —</option>
                  {(hierarchy.nodes || [])
                    .filter((n) => n.id !== editingNode.id)
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.full_name} ({n.employee_code}) — {n.designation}
                      </option>
                    ))}
                </select>
              </div>
              <div style={{ padding: '0.85rem 1.25rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" onClick={() => setEditingNode(null)} style={{ padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff' }}>Cancel</button>
                <button type="submit" disabled={saving} style={{ padding: '0.45rem 1rem', borderRadius: '8px', border: 'none', background: '#2357fe', color: '#fff', fontWeight: 600 }}>
                  {saving ? 'Saving...' : 'Update Manager'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
