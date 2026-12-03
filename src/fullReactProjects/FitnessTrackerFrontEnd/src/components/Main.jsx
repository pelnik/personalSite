import React, { useState, useEffect } from 'react';
import {
  Navbar,
  Routines,
  MyRoutines,
  UpdateRoutine,
  CreateRoutine,
  UpdateRoutineActivity,
  Activities,
  CreateActivity,
  CreatorRoutines,
  RoutineWithActivity,
  UpdateActivity,
  BadPath,
} from './';
import { Navigate, Routes, Route } from 'react-router-dom';
import { useAuth } from '../../../../components/Auth';
import '../../../../css/fitness-tracker.css';

const Main = () => {
  const { token } = useAuth();
  const [myRoutineEdit, setMyRoutineEdit] = useState({});
  const [myRoutineActivityEdit, setMyRoutineActivityEdit] = useState({});
  const [activityEdit, setActivityEdit] = useState({});
  const [selectedUser, setSelectedUser] = useState({});
  const [selectedActivity, setSelectedActivity] = useState({});

  useEffect(() => {
    document.title = `FitnessTrackr - The Fun Fitness Routine Tracking Site! -
    Matthew Pelnik, Data Analyst, Databricks and Spark`;
  }, []);

  return (
    <div id="fitnessMain">
      <Navbar token={token} />
      <Routes>
        <Route
          path="/"
          element={
            <Routines
              setSelectedUser={setSelectedUser}
              selectedActivity={selectedActivity}
              setSelectedActivity={setSelectedActivity}
            />
          }
        />
        <Route
          path="users/register"
          element={<Navigate to="/login?next=/fitness/my-routines" replace />}
        />
        <Route
          path="users/login"
          element={<Navigate to="/login?next=/fitness/my-routines" replace />}
        />
        <Route
          path="routines"
          element={
            <Routines
              setSelectedUser={setSelectedUser}
              selectedActivity={selectedActivity}
              setSelectedActivity={setSelectedActivity}
            />
          }
        />
        <Route
          path="my-routines"
          element={
            <MyRoutines
              token={token}
              setMyRoutineEdit={setMyRoutineEdit}
              setMyRoutineActivityEdit={setMyRoutineActivityEdit}
              setSelectedActivity={setSelectedActivity}
            />
          }
        />
        <Route
          path="my-routines/new"
          element={<CreateRoutine token={token} />}
        />
        <Route
          path="my-routines/update"
          element={
            <UpdateRoutine
              token={token}
              myRoutineEdit={myRoutineEdit}
              setMyRoutineEdit={setMyRoutineEdit}
            />
          }
        />
        <Route
          path="my-routines/update-routine-activity"
          element={
            <UpdateRoutineActivity
              token={token}
              myRoutineActivityEdit={myRoutineActivityEdit}
              setMyRoutineActivityEdit={setMyRoutineActivityEdit}
            />
          }
        />
        <Route
          path="activities"
          element={
            <Activities
              token={token}
              setActivityEdit={setActivityEdit}
              setSelectedActivity={setSelectedActivity}
            />
          }
        />
        <Route
          path="activities/new"
          element={<CreateActivity token={token} />}
        />
        <Route
          path="activities/update"
          element={
            <UpdateActivity
              token={token}
              activityEdit={activityEdit}
              setActivityEdit={setActivityEdit}
            />
          }
        />
        <Route
          path=":username/routines"
          element={
            <CreatorRoutines
              selectedUser={selectedUser}
              setSelectedUser={setSelectedUser}
            />
          }
        />
        <Route
          path="routines/:activityId"
          element={
            <RoutineWithActivity
              selectedActivity={selectedActivity}
              setSelectedActivity={setSelectedActivity}
            />
          }
        />
        <Route path="*" element={<BadPath />} />
      </Routes>
    </div>
  );
};

export default Main;
