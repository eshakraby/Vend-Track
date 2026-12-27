export default function LoadingState({ message = 'Loading data...' }) {
  return (
    <div className="card state-box">
      <div className="spinner" />
      <p>{message}</p>
    </div>
  );
}
