/**
 * Party Management Component - Admin only
 * Title, date, and cancel. Guest roster lives on the lobby.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from './ui/Button.jsx';
import { Input } from './ui/Input.jsx';
import { Modal } from './ui/Modal.jsx';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../utils/firebase.js';
import { HOME_PARTY_NOTICE_CANCELED } from '../utils/partyUiCopy.js';

export function PartyManagement({ party }) {
  const navigate = useNavigate();
  const [showModal, setShowModal] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [editingDate, setEditingDate] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const handleUpdateTitle = async () => {
    try {
      await updateDoc(doc(db, 'parties', party.id), {
        title: newTitle.trim() || null,
        updatedAt: new Date(),
      });
      setEditingTitle(false);
      setNewTitle('');
    } catch (error) {
      console.error('Error updating title:', error);
      alert('Failed to update title: ' + error.message);
    }
  };

  const handleUpdateDate = async () => {
    try {
      await updateDoc(doc(db, 'parties', party.id), {
        date: newDate ? new Date(newDate) : null,
        updatedAt: new Date(),
      });
      setEditingDate(false);
      setNewDate('');
    } catch (error) {
      console.error('Error updating date:', error);
      alert('Failed to update date: ' + error.message);
    }
  };

  const handleCancelParty = () => {
    setShowCancelConfirm(true);
  };

  const handleConfirmCancelParty = async () => {
    try {
      await updateDoc(doc(db, 'parties', party.id), {
        status: 'CANCELLED',
        updatedAt: new Date(),
      });

      setShowCancelConfirm(false);
      setShowModal(false);
      navigate('/', {
        replace: true,
        state: { homePartyNotice: HOME_PARTY_NOTICE_CANCELED },
      });
    } catch (error) {
      console.error('Error cancelling party:', error);
      alert('Failed to cancel party: ' + error.message);
    }
  };

  const formatDateForInput = (dateValue) => {
    if (!dateValue) return '';
    try {
      const d = dateValue?.toDate ? dateValue.toDate() : new Date(dateValue);
      if (isNaN(d.getTime())) return '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${year}-${month}-${day}T${hours}:${minutes}`;
    } catch (e) {
      return '';
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setShowModal(true)}
        className="bg-white/20 hover:bg-white/30 border-white/30"
      >
        Manage Party
      </Button>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Party Management"
        className="max-w-3xl"
      >
        <div className="space-y-6">
          <div className="border-b border-white/10 pb-4">
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-semibold text-white">Party Title</h3>
              {!editingTitle && (
                <Button variant="secondary" onClick={() => {
                  setEditingTitle(true);
                  setNewTitle(party.title || '');
                }}>
                  Edit
                </Button>
              )}
            </div>
            {editingTitle ? (
              <div className="space-y-2">
                <Input
                  type="text"
                  placeholder="e.g., Family Christmas Exchange 2025"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="bg-slate-950 border-slate-700 text-white placeholder:text-slate-400 focus-visible:border-purple-500"
                />
                <div className="flex gap-2">
                  <Button onClick={handleUpdateTitle}>Save</Button>
                  <Button variant="secondary" onClick={() => {
                    setEditingTitle(false);
                    setNewTitle('');
                  }}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-slate-300">
                {party.title || 'No title set'}
              </p>
            )}
          </div>

          <div className="border-b border-white/10 pb-4">
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-semibold text-white">Party Date</h3>
              {!editingDate && (
                <Button variant="secondary" onClick={() => {
                  setEditingDate(true);
                  setNewDate(formatDateForInput(party.date));
                }}>
                  Edit
                </Button>
              )}
            </div>
            {editingDate ? (
              <div className="space-y-2">
                <Input
                  type="datetime-local"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="bg-slate-950 border-slate-700 text-white placeholder:text-slate-400 focus-visible:border-purple-500"
                />
                <div className="flex gap-2">
                  <Button onClick={handleUpdateDate}>Save</Button>
                  <Button variant="secondary" onClick={() => {
                    setEditingDate(false);
                    setNewDate('');
                  }}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-slate-300">
                {party.date?.toDate ? party.date.toDate().toLocaleString() : 'Not set'}
              </p>
            )}
          </div>

          <div className="border border-red-500/30 bg-red-900/20 rounded-xl p-4">
            <h3 className="text-red-300 text-xs uppercase font-semibold mb-2 tracking-wide">Danger Zone</h3>
            <p className="text-slate-300 text-sm mb-4">
              This will permanently cancel the party.
              <br />
              This action cannot be undone. All participants will lose access.
            </p>
            <Button
              variant="danger"
              onClick={handleCancelParty}
              className="w-auto px-4"
            >
              Cancel Party
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={showCancelConfirm}
        onClose={() => setShowCancelConfirm(false)}
        title="⚠️ Confirm Party Cancellation"
        className="max-w-lg"
      >
        <div className="space-y-4">
          <div className="bg-red-900/20 border border-red-500/30 rounded-xl p-4">
            <p className="text-sm text-red-200 font-semibold mb-2">
              Are you absolutely sure you want to cancel this party?
            </p>
            <ul className="text-sm text-red-200/80 space-y-1 list-disc list-inside">
              <li>This action cannot be undone</li>
              <li>All participants will lose access</li>
              <li>The party will be marked as cancelled</li>
            </ul>
          </div>

          <div className="flex gap-3 justify-end pt-4">
            <Button
              variant="secondary"
              onClick={() => setShowCancelConfirm(false)}
            >
              No, Keep Party
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmCancelParty}
            >
              Yes, Cancel Party
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
