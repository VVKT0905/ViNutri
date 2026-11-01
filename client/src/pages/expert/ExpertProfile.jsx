import { useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Field, useToast } from '../../components/ui.jsx';
import { STATUS_LABEL } from '../../utils.js';

export default function ExpertProfile() {
  const { user, meta, refreshUser } = useAuth();
  const toast = useToast();
  const e = user.expert;
  const [f, setF] = useState({ specialty: e.specialty, bio: e.bio, yearsExperience: e.yearsExperience });
  const save = async (ev) => {
    ev.preventDefault();
    try {
      await api.put('/expert/profile', { ...f, yearsExperience: Number(f.yearsExperience) });
      await refreshUser();
      toast('Đã cập nhật hồ sơ');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <>
      <div className="page-head"><h1>🪪 Hồ sơ chuyên gia</h1></div>
      <form className="card stack" onSubmit={save} style={{ maxWidth: 720 }}>
        <div className="row">
          <span className="badge purple">{meta?.expertTypes[e.expertType]}</span>
          <span className={`badge ${e.verificationStatus === 'APPROVED' ? 'green' : 'orange'}`}>{STATUS_LABEL[e.verificationStatus] || e.verificationStatus}</span>
          <small>Chứng chỉ: {e.licenseNo}</small>
        </div>
        <Field label="Chuyên môn"><input value={f.specialty} onChange={(x) => setF({ ...f, specialty: x.target.value })} /></Field>
        <Field label="Số năm kinh nghiệm"><input type="number" value={f.yearsExperience} onChange={(x) => setF({ ...f, yearsExperience: x.target.value })} /></Field>
        <Field label="Giới thiệu"><textarea rows={4} value={f.bio} onChange={(x) => setF({ ...f, bio: x.target.value })} /></Field>
        <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu</button>
      </form>
    </>
  );
}
